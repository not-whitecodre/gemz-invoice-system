import "server-only";
import Decimal from "decimal.js";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/** Locks the invoice row until the transaction ends, so two payments recorded at once can't both fit the same balance. */
export async function lockInvoice(tx: Prisma.TransactionClient, invoiceId: string) {
  await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
}

/**
 * Works amountPaid and the status out again from the payments that have not been reversed. Always recomputed from the
 * rows, never adjusted up or down, so it can't drift. Draft and void invoices are left alone.
 */
export async function recomputeInvoicePayment(tx: Prisma.TransactionClient, invoiceId: string) {
  const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { total: true, status: true } });
  const active = await tx.payment.aggregate({ where: { invoiceId, reversedAt: null }, _sum: { amount: true } });
  const paid = new Decimal(active._sum.amount?.toString() ?? "0");
  const total = new Decimal(invoice.total.toString());
  if (invoice.status === "DRAFT" || invoice.status === "VOID") return { paid, status: invoice.status };
  const status = paid.gte(total) ? "PAID" : paid.gt(0) ? "PARTLY_PAID" : "SENT";
  await tx.invoice.update({ where: { id: invoiceId }, data: { amountPaid: paid.toFixed(2), status } });
  return { paid, status };
}

/** Who the receipt goes to: the primary contact, else the first contact, else the client's own email. */
export async function receiptRecipient(clientId: string): Promise<{ email: string; name: string | null } | null> {
  const client = await prisma.client.findUnique({ where: { id: clientId }, include: { contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 } } });
  if (!client) return null;
  const contact = client.contacts[0];
  if (contact) return { email: contact.email, name: contact.name };
  return client.email ? { email: client.email, name: null } : null;
}
