"use server";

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
  const doc = await loadInvoiceById(invoiceId);
  if (!doc) return { ok: true, receipt: "skipped" };
  const to = await receiptRecipient(doc.clientId);
  if (!to) return { ok: true, receipt: "failed", receiptError: "The client has no email address." };
  const account = await getMailAccount();
  if (!account) return { ok: true, receipt: "failed", receiptError: "Email isn't set up yet. An admin needs to save a mailbox in Settings > Email sender." };

  const mail = receiptEmail(doc, { amount: formatMoneyCode(d.amount, doc.currency), date: formatDate(toDbDate(d.paidAt)), method: METHOD_LABEL[d.method as PaymentMethodKey], reference: d.reference }, { url: publicInvoiceUrl(doc.publicToken), replyTo: account.replyTo });
  const pdf = await renderInvoicePdf(doc);
  const result = await deliverEmail(to.email, { ...mail, attachments: [{ filename: pdfFileName(doc), content: pdf, contentType: "application/pdf" }] });
  await prisma.invoiceEmail.create({ data: { invoiceId, toEmail: to.email, subject: mail.subject, kind: "RECEIPT", delivered: result.ok, error: result.ok ? null : result.error } });
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return result.ok ? { ok: true, receipt: "sent" } : { ok: true, receipt: "failed", receiptError: result.error };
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
