import "server-only";
import { publicInvoiceUrl } from "@/lib/app-url";
import { logAudit } from "@/lib/audit";
import { deliverEmail } from "@/lib/email";
import type { InvoiceDocument } from "@/lib/invoice-document";
import { invoiceEmail } from "@/lib/invoice-email";
import { pdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { getMailAccount } from "@/lib/mail-sender";
import { prisma } from "@/lib/prisma";

export type EmailResult = { ok: true; sent: number; failed: { to: string; reason: string }[] } | { ok: false; error: string };

/**
 * Emails a sent invoice (PDF attached, plus a link to view it online), one email and one InvoiceEmail row per address,
 * so one bad address doesn't hide the others' result. The caller has already checked the addresses are allowed.
 * `actorId` is null when the system sends it (an agreement set to send automatically).
 */
export async function emailInvoice(doc: NonNullable<InvoiceDocument>, to: string[], message: string, actorId: string | null): Promise<EmailResult> {
  const account = await getMailAccount();
  if (!account) return { ok: false, error: "Email isn't set up yet. An admin needs to save a mailbox in Settings > Email sender." };

  const pdf = await renderInvoicePdf(doc);
  const mail = invoiceEmail(doc, { url: publicInvoiceUrl(doc.publicToken), message, replyTo: account.replyTo });
  const attachments = [{ filename: pdfFileName(doc), content: pdf, contentType: "application/pdf" }];

  const failed: { to: string; reason: string }[] = [];
  for (const address of to) {
    const result = await deliverEmail(address, { ...mail, attachments });
    await prisma.invoiceEmail.create({
      data: { invoiceId: doc.id, toEmail: address, subject: mail.subject, kind: "INVOICE", delivered: result.ok, error: result.ok ? null : result.error },
    });
    if (!result.ok) failed.push({ to: address, reason: result.error });
  }
  const sent = to.length - failed.length;
  await logAudit(prisma, {
    actorId,
    action: "Emailed invoice",
    entityType: "Invoice",
    entityId: doc.id,
    detail: `${doc.number}: ${sent} delivered${failed.length ? `, ${failed.length} failed` : ""}`,
  });
  return { ok: true, sent, failed };
}
