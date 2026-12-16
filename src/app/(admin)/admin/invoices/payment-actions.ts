"use server";

import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { publicInvoiceUrl } from "@/lib/app-url";
import { logAudit } from "@/lib/audit";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso, toDbDate } from "@/lib/dates";
import { deliverEmail } from "@/lib/email";
import { formatDate, formatMoneyCode } from "@/lib/format";
import { loadInvoiceById } from "@/lib/invoice-document";
import { pdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { getMailAccount } from "@/lib/mail-sender";
import { METHOD_LABEL, type PaymentMethodKey } from "@/lib/payment-methods";
import { receiptEmail } from "@/lib/payment-email";
import { lockInvoice, receiptRecipient, recomputeInvoicePayment } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { fieldErrors, paymentSchema, type PaymentInput } from "@/lib/validation";

export type PaymentResult =
  | { ok: true; receipt: "sent" | "failed" | "skipped"; receiptError?: string }
  | { ok: false; error: string; fields?: Record<string, string> };

export async function recordPaymentAction(invoiceId: string, input: PaymentInput, sendReceipt: boolean): Promise<PaymentResult> {
  const session = await requireBillingEditor();
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  const d = parsed.data;
  if (d.paidAt > todayIso()) return { ok: false, error: "Fix the highlighted fields.", fields: { paidAt: "The payment date can't be in the future." } };

  const outcome = await prisma.$transaction(async (tx): Promise<{ ok: false; error: string; fields?: Record<string, string> } | { ok: true; paymentId: string; currency: string }> => {
    await lockInvoice(tx, invoiceId);
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId }, select: { status: true, number: true, currency: true, total: true, amountPaid: true, issueDate: true } });
    if (!invoice) return { ok: false, error: "That invoice no longer exists." };
    if (invoice.status !== "SENT" && invoice.status !== "PARTLY_PAID") {
      return { ok: false, error: invoice.status === "PAID" ? "This invoice is already paid in full." : "Payments can only be recorded on a sent invoice." };
    }
    const balance = new Decimal(invoice.total.toString()).minus(invoice.amountPaid.toString());
    const amount = new Decimal(d.amount);
    if (amount.gt(balance)) {
      return { ok: false, error: "That is more than the balance due.", fields: { amount: `The balance due is ${formatMoneyCode(balance.toFixed(2), invoice.currency)}. Record at most that.` } };
    }
    const payment = await tx.payment.create({
      data: { invoiceId, amount: amount.toFixed(2), method: d.method, paidAt: toDbDate(d.paidAt), reference: d.reference, note: d.note, recordedById: session.user.id },
    });
    const after = await recomputeInvoicePayment(tx, invoiceId);
    await logAudit(tx, {
      actorId: session.user.id,
      action: "Recorded payment",
      entityType: "Invoice",
      entityId: invoiceId,
      detail: `${invoice.number}: ${formatMoneyCode(amount.toFixed(2), invoice.currency)} by ${METHOD_LABEL[d.method]}${d.reference ? ` (${d.reference})` : ""}. ${after.status === "PAID" ? "Now paid in full." : "Part paid."}`,
    });
    return { ok: true, paymentId: payment.id, currency: invoice.currency };
  });
  if (!outcome.ok) return outcome;

  revalidatePath("/admin/invoices");
  revalidatePath(`/admin/invoices/${invoiceId}`);
  if (!sendReceipt) return { ok: true, receipt: "skipped" };

  // The payment is already saved. A receipt problem is reported, never rolled back.
  const sent = await sendReceipt_(invoiceId, { amount: d.amount, paidAt: d.paidAt, method: d.method as PaymentMethodKey, reference: d.reference });
  return sent.ok ? { ok: true, receipt: "sent" } : { ok: true, receipt: "failed", receiptError: sent.error };
}

type ReceiptPayment = { amount: string; paidAt: string; method: PaymentMethodKey; reference: string | null };

/** Emails the receipt for one payment (updated invoice attached) and records it as an InvoiceEmail. Never throws. */
async function sendReceipt_(invoiceId: string, p: ReceiptPayment): Promise<{ ok: true } | { ok: false; error: string }> {
  const doc = await loadInvoiceById(invoiceId);
  if (!doc) return { ok: false, error: "The invoice no longer exists." };
  const to = await receiptRecipient(doc.clientId);
  if (!to) return { ok: false, error: "The client has no email address." };
  const account = await getMailAccount();
  if (!account) return { ok: false, error: "Email isn't set up yet. An admin needs to save a mailbox in Settings > Email sender." };

  const mail = receiptEmail(doc, { amount: formatMoneyCode(p.amount, doc.currency), date: formatDate(toDbDate(p.paidAt)), method: METHOD_LABEL[p.method], reference: p.reference }, { url: publicInvoiceUrl(doc.publicToken), replyTo: account.replyTo });
  const pdf = await renderInvoicePdf(doc);
  const result = await deliverEmail(to.email, { ...mail, attachments: [{ filename: pdfFileName(doc), content: pdf, contentType: "application/pdf" }] });
  await prisma.invoiceEmail.create({ data: { invoiceId, toEmail: to.email, subject: mail.subject, kind: "RECEIPT", delivered: result.ok, error: result.ok ? null : result.error } });
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export type ClientPaymentInput = { currency: string; paidAt: string; method: string; reference: string; note: string; allocations: { invoiceId: string; amount: string }[] };

/** One payment from a client that covers several invoices: one Payment row per invoice, tied together by a batch id. */
export async function recordClientPaymentAction(clientId: string, input: ClientPaymentInput, sendReceipts: boolean): Promise<{ ok: true; failedReceipts: number } | { ok: false; error: string; fields?: Record<string, string> }> {
  const session = await requireBillingEditor();
  const total = input.allocations.reduce((t, a) => t.plus(/^\d{1,16}(\.\d{1,2})?$/.test(a.amount?.trim() ?? "") ? a.amount.trim() : "0"), new Decimal(0));
  const parsed = paymentSchema.safeParse({ amount: total.toFixed(2), paidAt: input.paidAt, method: input.method, reference: input.reference, note: input.note });
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    if (fields.amount) return { ok: false, error: "Put an amount on at least one invoice.", fields: { allocations: "Put an amount on at least one invoice." } };
    return { ok: false, error: "Fix the highlighted fields.", fields };
  }
  const d = parsed.data;
  if (d.paidAt > todayIso()) return { ok: false, error: "Fix the highlighted fields.", fields: { paidAt: "The payment date can't be in the future." } };

  const lines = input.allocations.filter((a) => new Decimal(/^\d{1,16}(\.\d{1,2})?$/.test(a.amount?.trim() ?? "") ? a.amount.trim() : "0").gt(0)).map((a) => ({ invoiceId: a.invoiceId, amount: new Decimal(a.amount.trim()) }));
  if (new Set(lines.map((l) => l.invoiceId)).size !== lines.length) return { ok: false, error: "An invoice is listed twice." };
  const batchId = randomUUID();

  const outcome = await prisma.$transaction(async (tx): Promise<{ ok: false; error: string; fields?: Record<string, string> } | { ok: true; paid: { invoiceId: string; amount: string }[] }> => {
    // Locked in a fixed order, so two people recording at once can't deadlock.
    for (const id of lines.map((l) => l.invoiceId).sort()) await lockInvoice(tx, id);
    const paid: { invoiceId: string; amount: string }[] = [];
    for (const line of lines) {
      const invoice = await tx.invoice.findUnique({ where: { id: line.invoiceId }, select: { clientId: true, status: true, number: true, currency: true, total: true, amountPaid: true } });
      if (!invoice || invoice.clientId !== clientId) return { ok: false, error: "One of the invoices doesn't belong to this client." };
      if (invoice.currency !== input.currency) return { ok: false, error: "A payment can only cover invoices in one currency." };
      if (invoice.status !== "SENT" && invoice.status !== "PARTLY_PAID") return { ok: false, error: `Invoice ${invoice.number} can't take a payment any more. Reload the page.` };
      const balance = new Decimal(invoice.total.toString()).minus(invoice.amountPaid.toString());
      if (line.amount.gt(balance)) return { ok: false, error: `${invoice.number}: more than the balance due.`, fields: { allocations: `${invoice.number} has only ${formatMoneyCode(balance.toFixed(2), invoice.currency)} due.` } };
      await tx.payment.create({ data: { invoiceId: line.invoiceId, amount: line.amount.toFixed(2), method: d.method, paidAt: toDbDate(d.paidAt), reference: d.reference, note: d.note, recordedById: session.user.id, batchId } });
      const after = await recomputeInvoicePayment(tx, line.invoiceId);
      await logAudit(tx, {
        actorId: session.user.id,
        action: "Recorded payment",
        entityType: "Invoice",
        entityId: line.invoiceId,
        detail: `${invoice.number}: ${formatMoneyCode(line.amount.toFixed(2), invoice.currency)} by ${METHOD_LABEL[d.method]}${d.reference ? ` (${d.reference})` : ""}, part of one payment over ${lines.length} invoices. ${after.status === "PAID" ? "Now paid in full." : "Part paid."}`,
      });
      paid.push({ invoiceId: line.invoiceId, amount: line.amount.toFixed(2) });
    }
    return { ok: true, paid };
  });
  if (!outcome.ok) return outcome;

  revalidatePath("/admin/invoices");
  revalidatePath(`/admin/clients/${clientId}`);
  let failedReceipts = 0;
  if (sendReceipts) {
    for (const p of outcome.paid) {
      const r = await sendReceipt_(p.invoiceId, { amount: p.amount, paidAt: d.paidAt, method: d.method as PaymentMethodKey, reference: d.reference });
      if (!r.ok) failedReceipts++;
    }
  }
  return { ok: true, failedReceipts };
}

/** A wrong payment is reversed (kept on record, struck through) and a correct one recorded. Payments are never edited. */
export async function reversePaymentAction(paymentId: string, reason: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireBillingEditor();
  const why = reason.trim();
  if (why.length < 3) return { ok: false, error: "Say why the payment is being reversed." };
  if (why.length > 500) return { ok: false, error: "Keep the reason under 500 characters." };

  const found = await prisma.payment.findUnique({ where: { id: paymentId }, select: { invoiceId: true } });
  if (!found) return { ok: false, error: "That payment no longer exists." };
  const invoiceId = found.invoiceId;

  const result = await prisma.$transaction(async (tx): Promise<{ ok: true } | { ok: false; error: string }> => {
    await lockInvoice(tx, invoiceId);
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { invoice: { select: { number: true, currency: true, status: true } } } });
    if (!payment) return { ok: false, error: "That payment no longer exists." };
    if (payment.reversedAt) return { ok: false, error: "This payment is already reversed." };
    if (payment.invoice.status === "VOID") return { ok: false, error: "This invoice is void." };
    await tx.payment.update({ where: { id: paymentId }, data: { reversedAt: new Date(), reversalNote: why } });
    const after = await recomputeInvoicePayment(tx, invoiceId);
    await logAudit(tx, {
      actorId: session.user.id,
      action: "Reversed payment",
      entityType: "Invoice",
      entityId: invoiceId,
      detail: `${payment.invoice.number}: ${formatMoneyCode(payment.amount.toString(), payment.invoice.currency)} reversed (${why}). Invoice is now ${after.status === "SENT" ? "unpaid" : after.status === "PARTLY_PAID" ? "part paid" : "paid"}.`,
    });
    return { ok: true };
  });
  if (result.ok) {
    revalidatePath("/admin/invoices");
    revalidatePath(`/admin/invoices/${invoiceId}`);
  }
  return result;
}
