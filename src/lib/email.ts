import "server-only";
import { getMailAccount } from "@/lib/mail-sender";
import { SmtpFailure, sendSmtp } from "@/lib/smtp-transport";

export type DeliveryResult = { ok: true } | { ok: false; error: string; shortReason: string };

/**
 * Sends one email through the saved mailbox. It never throws: a failure comes back as a sentence a person can act
 * on, so callers can record it (InvoiceEmail) and offer Resend instead of losing the invoice.
 */
export async function deliverEmail(to: string, mail: { subject: string; html: string; text?: string; attachments?: { filename: string; content: Buffer; contentType: string }[] }): Promise<DeliveryResult> {
  try {
    const account = await getMailAccount();
    if (!account) {
      return { ok: false, error: "Email isn't set up yet. An admin needs to save a mailbox in Settings > Email sender.", shortReason: "email isn't set up" };
    }
    await sendSmtp(account.smtp, { from: account.from, to, replyTo: account.replyTo, ...mail });
    return { ok: true };
  } catch (error) {
    if (error instanceof SmtpFailure) return { ok: false, error: error.message, shortReason: error.short };
    return { ok: false, error: "The email couldn't be sent.", shortReason: "email service error" };
  }
}

export function testEmail(params: { name: string; senderHeader: string; replyTo: string | null }) {
  const reply = params.replyTo ? `Replies go to ${params.replyTo}.` : "Replies are not monitored.";
  return {
    subject: "Gemz Invoicing test email",
    text: `Hello ${params.name}, this is a test from Gemz Invoicing. It was sent as ${params.senderHeader}. ${reply}`,
    html: `<p>Hello ${escapeHtml(params.name)},</p><p>This is a test from Gemz Invoicing. It was sent as <strong>${escapeHtml(params.senderHeader)}</strong>.</p><p>${escapeHtml(reply)}</p>`,
  };
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}
