"use server";

import { revalidatePath } from "next/cache";
import { requireBillingEditor } from "@/lib/dal";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { fieldErrors, productSchema, type ProductInput } from "@/lib/validation";

// Server actions return a result instead of throwing: thrown messages are hidden in production builds.
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; fields?: Record<string, string> };

const NOT_FOUND = { ok: false, error: "That product no longer exists." } as const;

export async function createProductAction(input: ProductInput): Promise<Result<{ id: string }>> {
  const session = await requireBillingEditor();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const product = await prisma.product.create({ data: parsed.data });
  await logAudit(prisma, {
    actorId: session.user.id,
    action: "Created product",
    entityType: "Product",
    entityId: product.id,
    detail: `${product.name}, ${product.currency} ${parsed.data.unitPrice}`,
  });
  revalidatePath("/admin/products");
  return { ok: true, id: product.id };
}

export async function updateProductAction(id: string, input: ProductInput): Promise<Result> {
  const session = await requireBillingEditor();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const before = await prisma.product.findUnique({ where: { id } });
  if (!before) return NOT_FOUND;
  await prisma.product.update({ where: { id }, data: parsed.data });

  // Compare as text so 250000 and 250000.00 count as the same price.
  const norm = (v: unknown) => (v === null || v === undefined ? "" : Number.isNaN(Number(v)) || v === "" ? String(v) : String(Number(v)));
  const changed = (Object.keys(parsed.data) as (keyof typeof parsed.data)[]).filter((k) => norm(before[k]) !== norm(parsed.data[k]));
  await logAudit(prisma, {
    actorId: session.user.id,
    action: "Updated product",
    entityType: "Product",
    entityId: id,
    detail: changed.length ? `${parsed.data.name}: changed ${changed.join(", ")}` : `${parsed.data.name}: no changes`,
  });
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${id}`);
  return { ok: true };
}

// Products are deactivated, never deleted: invoice lines and agreements keep pointing at them.
export async function setProductActiveAction(id: string, active: boolean): Promise<Result> {
  const session = await requireBillingEditor();
  const product = await prisma.product.findUnique({ where: { id }, select: { name: true } });
  if (!product) return NOT_FOUND;
  await prisma.product.update({ where: { id }, data: { isActive: active } });
  await logAudit(prisma, { actorId: session.user.id, action: active ? "Reactivated product" : "Deactivated product", entityType: "Product", entityId: id, detail: product.name });
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${id}`);
  return { ok: true };
}
