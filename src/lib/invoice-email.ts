import "server-only";
import { escapeHtml } from "@/lib/email";
import type { InvoiceDocument } from "@/lib/invoice-document";

/** The email sent with an invoice: a short summary, a link to view it online, and the PDF attached. */
export function invoiceEmail(doc: NonNullable<InvoiceDocument>, opts: { url: string; message: string; replyTo: string | null }) {
  const number = doc.number ?? "";
  const subject = `Invoice ${number} from ${doc.seller.tradingName}`;
  const note = opts.message.trim();
  const text = [
    `Hello ${doc.billTo.name},`,
    "",
    note || `Please find invoice ${number} attached.`,
    "",
    `Invoice: ${number}`,
    `Amount due: ${doc.totals.balance}`,
    `Due date: ${doc.dueDate}`,
    "",
    `View it online: ${opts.url}`,
    "",
    doc.seller.tradingName,
    opts.replyTo ? `Questions? Reply to ${opts.replyTo}.` : "",
  ].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b2a30;font-size:15px;line-height:1.5;max-width:560px">
<p>Hello ${escapeHtml(doc.billTo.name)},</p>
<p style="white-space:pre-wrap">${escapeHtml(note || `Please find invoice ${number} attached.`)}</p>
<table style="border-collapse:collapse;margin:16px 0;border:1px solid #d5dde0;width:100%">
<tr><td style="padding:8px 12px;color:#5b6b72">Invoice</td><td style="padding:8px 12px;text-align:right"><strong>${escapeHtml(number)}</strong></td></tr>
<tr><td style="padding:8px 12px;color:#5b6b72;border-top:1px solid #d5dde0">Amount due</td><td style="padding:8px 12px;text-align:right;border-top:1px solid #d5dde0"><strong>${escapeHtml(doc.totals.balance)}</strong></td></tr>
<tr><td style="padding:8px 12px;color:#5b6b72;border-top:1px solid #d5dde0">Due date</td><td style="padding:8px 12px;text-align:right;border-top:1px solid #d5dde0">${escapeHtml(doc.dueDate)}</td></tr>
</table>
<p><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:#0e637e;color:#ffffff;padding:10px 18px;text-decoration:none;border-radius:2px">View invoice</a></p>
<p style="color:#5b6b72;font-size:13px">${escapeHtml(doc.seller.tradingName)}${opts.replyTo ? ` &middot; Questions? Reply to ${escapeHtml(opts.replyTo)}.` : ""}</p>
</div>`;
  return { subject, text, html };
}
