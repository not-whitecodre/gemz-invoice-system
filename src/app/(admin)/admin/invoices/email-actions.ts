"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireBillingEditor } from "@/lib/dal";
import { deliverEmail } from "@/lib/email";
import { loadInvoiceById } from "@/lib/invoice-document";
import { invoiceEmail } from "@/lib/invoice-email";
import { pdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { publicInvoiceUrl } from "@/lib/app-url";
import { getMailAccount } from "@/lib/mail-sender";
import { prisma } from "@/lib/prisma";

export type EmailResult = { ok: true; sent: number; failed: { to: string; reason: string }[] } | { ok: false; error: string };

/**
 * Emails a sent invoice (PDF attached, plus a link to view it online) to the chosen people at the client. Each
 * recipient is its own email and its own InvoiceEmail row, so one bad address doesn't hide the others' result.
 * Recipients must be the client's own contacts or client email; the action ignores any other address.
 */
export async function emailInvoiceAction(invoiceId: string, recipients: string[], message: string): Promise<EmailResult> {
  const session = await requireBillingEditor();
  const doc = await loadInvoiceById(invoiceId);
  if (!doc) return { ok: false, error: "That invoice no longer exists." };
  if (doc.status === "DRAFT") return { ok: false, error: "Send the invoice first. A draft can't be emailed." };
  if (doc.status === "VOID") return { ok: false, error: "A void invoice can't be emailed." };
  if (message.length > 1000) return { ok: false, error: "Keep the message under 1,000 characters." };

  const client = await prisma.client.findUnique({ where: { id: doc.clientId }, include: { contacts: true } });
  const allowed = new Set([...(client?.contacts.map((c) => c.email) ?? []), ...(client?.email ? [client.email] : [])].map((e) => e.toLowerCase()));
  const to = [...new Set(recipients.map((r) => r.trim().toLowerCase()))].filter((r) => allowed.has(r));
  if (to.length === 0) return { ok: false, error: "Choose at least one person to send it to." };

  const account = await getMailAccount();
  if (!account) return { ok: false, error: "Email isn't set up yet. An admin needs to save a mailbox in Settings > Email sender." };

  const pdf = await renderInvoicePdf(doc);
  const mail = invoiceEmail(doc, { url: publicInvoiceUrl(doc.publicToken), message, replyTo: account.replyTo });
  const attachments = [{ filename: pdfFileName(doc), content: pdf, contentType: "application/pdf" }];

  const failed: { to: string; reason: string }[] = [];
  for (const address of to) {
    const result = await deliverEmail(address, { ...mail, attachments });
    await prisma.invoiceEmail.create({
      data: { invoiceId, toEmail: address, subject: mail.subject, kind: "INVOICE", delivered: result.ok, error: result.ok ? null : result.error },
    });
    if (!result.ok) failed.push({ to: address, reason: result.error });
  }
  const sent = to.length - failed.length;
  await logAudit(prisma, {
    actorId: session.user.id,
    action: "Emailed invoice",
    entityType: "Invoice",
    entityId: invoiceId,
    detail: `${doc.number}: ${sent} delivered${failed.length ? `, ${failed.length} failed` : ""}`,
  });
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return { ok: true, sent, failed };
}
