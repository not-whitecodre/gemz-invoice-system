"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/dal";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { companySchema, fieldErrors, type CompanyInput } from "@/lib/validation";

export type Result = { ok: true } | { ok: false; error: string; fields?: Record<string, string> };

export async function saveCompanyAction(input: CompanyInput): Promise<Result> {
  const session = await requireAdmin();
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const { defaultDueDays, defaultTaxRate, ...rest } = parsed.data;
  const data = { ...rest, defaultTaxRate: defaultTaxRate as string, defaultDueDays: Number(defaultDueDays) };
  await prisma.setting.upsert({ where: { id: "gemz" }, update: data, create: { id: "gemz", ...data } });
  await logAudit(prisma, { actorId: session.user.id, action: "Updated company details", entityType: "Setting", entityId: "gemz" });
  revalidatePath("/admin/settings/company");
  return { ok: true };
}
