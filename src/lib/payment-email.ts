import "server-only";
import { escapeHtml } from "@/lib/email";
import type { InvoiceDocument } from "@/lib/invoice-document";

/** The receipt sent when a payment is recorded: what was received, and what is still owing. */
export function receiptEmail(
  doc: NonNullable<InvoiceDocument>,
  payment: { amount: string; date: string; method: string; reference: string | null },
  opts: { url: string; replyTo: string | null },
) {
  const number = doc.number ?? "";
  const settled = doc.status === "PAID";
  const subject = `Payment received for invoice ${number}`;
  const rows: [string, string][] = [
    ["Invoice", number],
    ["Payment received", payment.amount],
    ["Date", payment.date],
    ["Method", payment.method],
    ...(payment.reference ? ([["Reference", payment.reference]] as [string, string][]) : []),
    [settled ? "Status" : "Balance due", settled ? "Paid in full" : doc.totals.balance],
  ];
  const text = [
    `Hello ${doc.billTo.name},`,
    "",
    `Thank you. We have received your payment for invoice ${number}.`,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `View the invoice: ${opts.url}`,
    "",
    doc.seller.tradingName,
    opts.replyTo ? `Questions? Reply to ${opts.replyTo}.` : "",
  ].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b2a30;font-size:15px;line-height:1.5;max-width:560px">
<p>Hello ${escapeHtml(doc.billTo.name)},</p>
<p>Thank you. We have received your payment for invoice ${escapeHtml(number)}.</p>
<table style="border-collapse:collapse;margin:16px 0;border:1px solid #d5dde0;width:100%">
${rows.map(([k, v], i) => `<tr><td style="padding:8px 12px;color:#5b6b72;${i ? "border-top:1px solid #d5dde0" : ""}">${escapeHtml(k)}</td><td style="padding:8px 12px;text-align:right;${i ? "border-top:1px solid #d5dde0" : ""}"><strong>${escapeHtml(v)}</strong></td></tr>`).join("\n")}
</table>
<p><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:#0e637e;color:#ffffff;padding:10px 18px;text-decoration:none;border-radius:2px">View invoice</a></p>
<p style="color:#5b6b72;font-size:13px">${escapeHtml(doc.seller.tradingName)}${opts.replyTo ? ` &middot; Questions? Reply to ${escapeHtml(opts.replyTo)}.` : ""}</p>
</div>`;
  return { subject, text, html };
}
