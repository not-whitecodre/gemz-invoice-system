"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { requireBillingEditor } from "@/lib/dal";
import { toDbDate } from "@/lib/dates";
import { lineAmounts, sumLines } from "@/lib/invoice-math";
import { prisma } from "@/lib/prisma";
import { invoiceFieldErrors, invoiceSchema, type InvoiceInput } from "@/lib/validation";

// Server actions return a result instead of throwing: thrown messages are hidden in production builds.
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; fields?: Record<string, string> };

const NOT_FOUND = { ok: false, error: "That invoice no longer exists." } as const;
const LOCKED = { ok: false, error: "Only a draft can be changed. A sent invoice is locked; void it and raise a new one." } as const;

function lineRows(lines: ReturnType<typeof invoiceSchema.parse>["lines"]) {
  return lines.map((l, i) => ({
    productId: l.productId,
    position: i + 1,
    description: l.description,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    taxRate: l.taxRate,
    lineTotal: lineAmounts(l).net.toFixed(2),
  }));
}

async function prepare(input: InvoiceInput): Promise<Result<{ data: ReturnType<typeof invoiceSchema.parse> }>> {
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: invoiceFieldErrors(parsed.error) };
  const client = await prisma.client.findUnique({ where: { id: parsed.data.clientId }, select: { isArchived: true } });
  if (!client) return { ok: false, error: "Choose a client.", fields: { clientId: "That client no longer exists." } };
  if (client.isArchived) return { ok: false, error: "That client is archived.", fields: { clientId: "Restore the client before billing them." } };
  // A product reference that no longer exists is dropped rather than failing the save.
  const ids = [...new Set(parsed.data.lines.map((l) => l.productId).filter((v): v is string => !!v))];
  const found = ids.length ? await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } }) : [];
  const known = new Set(found.map((p) => p.id));
  parsed.data.lines = parsed.data.lines.map((l) => ({ ...l, productId: l.productId && known.has(l.productId) ? l.productId : null }));
  return { ok: true, data: parsed.data };
}

function header(d: ReturnType<typeof invoiceSchema.parse>) {
  const totals = sumLines(d.lines);
  return {
    clientId: d.clientId,
    currency: d.currency,
    // NGN invoices have no rate; a rate typed before switching currency back is discarded.
    exchangeRate: d.currency === "NGN" ? null : d.exchangeRate,
    issueDate: toDbDate(d.issueDate),
    dueDate: toDbDate(d.dueDate),
    externalReference: d.externalReference,
    notes: d.notes,
    terms: d.terms,
    subtotal: totals.subtotal.toFixed(2),
    taxTotal: totals.tax.toFixed(2),
    total: totals.total.toFixed(2),
  };
}

export async function createInvoiceAction(input: InvoiceInput): Promise<Result<{ id: string }>> {
  const session = await requireBillingEditor();
  const prep = await prepare(input);
  if (!prep.ok) return prep;
  const d = prep.data;

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: { ...header(d), billToName: "", status: "DRAFT", createdById: session.user.id, lines: { create: lineRows(d.lines) } },
    });
    await logAudit(tx, { actorId: session.user.id, action: "Created draft invoice", entityType: "Invoice", entityId: created.id, detail: `${d.currency} ${header(d).total}` });
    return created;
  });
  revalidatePath("/admin/invoices");
  return { ok: true, id: invoice.id };
}

export async function updateInvoiceAction(id: string, input: InvoiceInput): Promise<Result> {
  const session = await requireBillingEditor();
  const prep = await prepare(input);
  if (!prep.ok) return prep;
  const d = prep.data;

  const done = await prisma.$transaction(async (tx) => {
    // The status check and the write are one statement, so an invoice sent in another tab can't be overwritten.
    const moved = await tx.invoice.updateMany({ where: { id, status: "DRAFT" }, data: header(d) });
    if (moved.count === 0) return false;
    await tx.invoiceLine.deleteMany({ where: { invoiceId: id } });
    await tx.invoiceLine.createMany({ data: lineRows(d.lines).map((l) => ({ ...l, invoiceId: id })) });
    await logAudit(tx, { actorId: session.user.id, action: "Updated draft invoice", entityType: "Invoice", entityId: id, detail: `${d.currency} ${header(d).total}` });
    return true;
  });
  if (!done) {
    const exists = await prisma.invoice.findUnique({ where: { id }, select: { id: true } });
    return exists ? LOCKED : NOT_FOUND;
  }
  revalidatePath("/admin/invoices");
  revalidatePath(`/admin/invoices/${id}`);
  return { ok: true };
}

// Only a draft can be deleted: it has no number yet, so no gap is left. A sent invoice is voided instead.
export async function deleteDraftAction(id: string): Promise<Result> {
  const session = await requireBillingEditor();
  const removed = await prisma.$transaction(async (tx) => {
    const res = await tx.invoice.deleteMany({ where: { id, status: "DRAFT" } });
    if (res.count) await logAudit(tx, { actorId: session.user.id, action: "Deleted draft invoice", entityType: "Invoice", entityId: id });
    return res.count;
  });
  if (!removed) {
    const exists = await prisma.invoice.findUnique({ where: { id }, select: { id: true } });
    return exists ? LOCKED : NOT_FOUND;
  }
  revalidatePath("/admin/invoices");
  return { ok: true };
}

/**
 * Issue (mark as sent): assigns the next gapless number, freezes the client and company details onto the invoice and
 * locks it. Number, status and snapshot are written in one transaction, so a failure never burns a number.
 */
export async function issueInvoiceAction(id: string): Promise<Result<{ number: string }>> {
  const session = await requireBillingEditor();

  const result = await prisma.$transaction(async (tx): Promise<Result<{ number: string }>> => {
    const invoice = await tx.invoice.findUnique({ where: { id }, include: { client: true, lines: true } });
    if (!invoice) return NOT_FOUND;
    if (invoice.status !== "DRAFT") return { ok: false, error: "This invoice has already been sent." };
    if (invoice.lines.length === 0) return { ok: false, error: "Add at least one line before sending." };
    if (new Decimal(invoice.total.toString()).lte(0)) return { ok: false, error: "The total must be more than zero." };
    if (invoice.currency !== "NGN" && !invoice.exchangeRate) {
      return { ok: false, error: `Enter the exchange rate (naira per 1 ${invoice.currency}) before sending. Edit the draft to add it.` };
    }
    if (invoice.client.isArchived) return { ok: false, error: "That client is archived." };

    const settings = await tx.setting.upsert({ where: { id: "gemz" }, update: {}, create: { id: "gemz" } });
    const year = invoice.issueDate.getUTCFullYear();
    const key = `${settings.invoicePrefix}-${year}`;
    // One atomic increment; the number we use is the value before it.
    const seq = await tx.numberSequence.upsert({ where: { key }, update: { nextValue: { increment: 1 } }, create: { key, nextValue: 2 } });
    const number = `${key}-${String(seq.nextValue - 1).padStart(4, "0")}`;

    const c = invoice.client;
    const address = [c.addressLine, c.city, c.state, c.country].filter(Boolean).join(", ");
    const flipped = await tx.invoice.updateMany({
      where: { id, status: "DRAFT" },
      data: {
        number,
        status: "SENT",
        sentAt: new Date(),
        billToName: c.legalName || c.name,
        billToAddress: address || null,
        billToTin: c.tin,
        sellerTin: settings.tin || null,
      },
    });
    if (flipped.count === 0) return { ok: false, error: "This invoice has already been sent." };
    await logAudit(tx, { actorId: session.user.id, action: "Sent invoice", entityType: "Invoice", entityId: id, detail: `${number}, ${invoice.currency} ${invoice.total.toString()}` });
    return { ok: true, number };
  });

  if (result.ok) {
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${id}`);
  }
  return result;
}

export async function voidInvoiceAction(id: string, reason: string): Promise<Result> {
  const session = await requireBillingEditor();
  const why = reason.trim();
  if (why.length < 3) return { ok: false, error: "Say why the invoice is being voided.", fields: { reason: "Enter a reason of at least 3 characters." } };
  if (why.length > 500) return { ok: false, error: "Keep the reason under 500 characters.", fields: { reason: "Keep the reason under 500 characters." } };

  const result = await prisma.$transaction(async (tx): Promise<Result> => {
    const invoice = await tx.invoice.findUnique({ where: { id }, select: { status: true, number: true, amountPaid: true } });
    if (!invoice) return NOT_FOUND;
    if (invoice.status === "DRAFT") return { ok: false, error: "A draft has no number to void. Delete it instead." };
    if (invoice.status === "VOID") return { ok: false, error: "This invoice is already void." };
    if (new Decimal(invoice.amountPaid.toString()).gt(0)) return { ok: false, error: "This invoice has payments. Reverse them before voiding it." };
    const data: Prisma.InvoiceUpdateManyMutationInput = { status: "VOID", voidedAt: new Date(), voidReason: why };
    const res = await tx.invoice.updateMany({ where: { id, status: { in: ["SENT", "PARTLY_PAID"] } }, data });
    if (res.count === 0) return { ok: false, error: "This invoice can no longer be voided." };
    await logAudit(tx, { actorId: session.user.id, action: "Voided invoice", entityType: "Invoice", entityId: id, detail: `${invoice.number}: ${why}` });
    return { ok: true };
  });
  if (result.ok) {
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${id}`);
  }
  return result;
}
