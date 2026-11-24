"use server";

import { revalidatePath } from "next/cache";
import { requireBillingEditor } from "@/lib/dal";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { clientSchema, contactSchema, fieldErrors, type ClientInput, type ContactInput } from "@/lib/validation";

// Server actions return a result instead of throwing: thrown messages are hidden in production builds.
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; fields?: Record<string, string> };

const NOT_FOUND = { ok: false, error: "That client no longer exists." } as const;

export async function createClientAction(input: ClientInput): Promise<Result<{ id: string }>> {
  const session = await requireBillingEditor();
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const client = await prisma.client.create({ data: parsed.data });
  await logAudit(prisma, { actorId: session.user.id, action: "Created client", entityType: "Client", entityId: client.id, detail: client.name });
  revalidatePath("/admin/clients");
  return { ok: true, id: client.id };
}

export async function updateClientAction(id: string, input: ClientInput): Promise<Result> {
  const session = await requireBillingEditor();
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const before = await prisma.client.findUnique({ where: { id } });
  if (!before) return NOT_FOUND;
  await prisma.client.update({ where: { id }, data: parsed.data });

  const changed = (Object.keys(parsed.data) as (keyof typeof parsed.data)[]).filter((k) => (before[k] ?? null) !== (parsed.data[k] ?? null));
  await logAudit(prisma, {
    actorId: session.user.id,
    action: "Updated client",
    entityType: "Client",
    entityId: id,
    detail: changed.length ? `${parsed.data.name}: changed ${changed.join(", ")}` : `${parsed.data.name}: no changes`,
  });
  revalidatePath("/admin/clients");
  revalidatePath(`/admin/clients/${id}`);
  return { ok: true };
}

// Clients are archived, never deleted: invoices and agreements keep pointing at them.
export async function setClientArchivedAction(id: string, archived: boolean): Promise<Result> {
  const session = await requireBillingEditor();
  const client = await prisma.client.findUnique({ where: { id }, select: { name: true } });
  if (!client) return NOT_FOUND;
  await prisma.client.update({ where: { id }, data: { isArchived: archived } });
  await logAudit(prisma, { actorId: session.user.id, action: archived ? "Archived client" : "Restored client", entityType: "Client", entityId: id, detail: client.name });
  revalidatePath("/admin/clients");
  revalidatePath(`/admin/clients/${id}`);
  return { ok: true };
}

export async function saveContactAction(clientId: string, contactId: string | null, input: ContactInput): Promise<Result> {
  const session = await requireBillingEditor();
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, _count: { select: { contacts: true } } } });
  if (!client) return NOT_FOUND;

  if (contactId) {
    const found = await prisma.contact.findFirst({ where: { id: contactId, clientId }, select: { id: true } });
    if (!found) return { ok: false, error: "That contact no longer exists." };
    await prisma.contact.update({ where: { id: contactId }, data: parsed.data });
  } else {
    // The first contact is the primary one, so invoices always have someone to go to.
    await prisma.contact.create({ data: { ...parsed.data, clientId, isPrimary: client._count.contacts === 0 } });
  }
  await logAudit(prisma, {
    actorId: session.user.id,
    action: contactId ? "Updated contact" : "Added contact",
    entityType: "Client",
    entityId: clientId,
    detail: `${parsed.data.name} <${parsed.data.email}>`,
  });
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}

export async function makePrimaryContactAction(clientId: string, contactId: string): Promise<Result> {
  const session = await requireBillingEditor();
  const contact = await prisma.contact.findFirst({ where: { id: contactId, clientId }, select: { name: true } });
  if (!contact) return { ok: false, error: "That contact no longer exists." };
  await prisma.$transaction([
    prisma.contact.updateMany({ where: { clientId }, data: { isPrimary: false } }),
    prisma.contact.update({ where: { id: contactId }, data: { isPrimary: true } }),
  ]);
  await logAudit(prisma, { actorId: session.user.id, action: "Changed primary contact", entityType: "Client", entityId: clientId, detail: contact.name });
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}

export async function removeContactAction(clientId: string, contactId: string): Promise<Result> {
  const session = await requireBillingEditor();
  const contact = await prisma.contact.findFirst({ where: { id: contactId, clientId } });
  if (!contact) return { ok: false, error: "That contact no longer exists." };

  await prisma.contact.delete({ where: { id: contactId } });
  // If the primary contact was removed, the oldest remaining one takes over.
  if (contact.isPrimary) {
    const next = await prisma.contact.findFirst({ where: { clientId }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (next) await prisma.contact.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
  await logAudit(prisma, { actorId: session.user.id, action: "Removed contact", entityType: "Client", entityId: clientId, detail: `${contact.name} <${contact.email}>` });
  revalidatePath(`/admin/clients/${clientId}`);
  return { ok: true };
}
