"use server";

import { revalidatePath } from "next/cache";
import { requireBillingEditor } from "@/lib/dal";
import { loadInvoiceById } from "@/lib/invoice-document";
import { emailInvoice, type EmailResult } from "@/lib/invoice-send";
import { prisma } from "@/lib/prisma";

export type { EmailResult };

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

  const result = await emailInvoice(doc, to, message, session.user.id);
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return result;
}
