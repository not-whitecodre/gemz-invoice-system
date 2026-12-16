import "server-only";
import Decimal from "decimal.js";
import type { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";

export type IssueOutcome = { ok: true; number: string } | { ok: false; error: string };

/**
 * Issue (mark as sent) inside the caller's transaction: assigns the next gapless number, freezes the client and company
 * details onto the invoice and locks it. Used by the Send button and by agreements that send automatically, so both
 * follow exactly the same rules. `actorId` is null when the system does it.
 */
export async function issueInvoiceInTx(tx: Prisma.TransactionClient, id: string, actorId: string | null): Promise<IssueOutcome> {
  const invoice = await tx.invoice.findUnique({ where: { id }, include: { client: true, lines: true } });
  if (!invoice) return { ok: false, error: "That invoice no longer exists." };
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
  await logAudit(tx, { actorId, action: "Sent invoice", entityType: "Invoice", entityId: id, detail: `${number}, ${invoice.currency} ${invoice.total.toString()}` });
  return { ok: true, number };
}
