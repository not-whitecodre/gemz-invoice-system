"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { publicInvoiceUrl } from "@/lib/app-url";
import { logAudit } from "@/lib/audit";
import { requireBillingEditor } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export type RotateResult = { ok: true; url: string } | { ok: false; error: string };

/**
 * Gives the invoice a new public link and ends the old one at once, for when a link went to the wrong person.
 * The new token is 24 random bytes (the original ones are cuids, which are unique but not meant as secrets).
 * Emails and reminders sent from now on use the new link; ones already in inboxes stop working.
 */
export async function rotatePublicLinkAction(invoiceId: string): Promise<RotateResult> {
  const session = await requireBillingEditor();
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { status: true, number: true } });
  if (!invoice) return { ok: false, error: "That invoice could not be found." };
  if (invoice.status === "DRAFT") return { ok: false, error: "A draft has no public link yet. It gets one when it is sent." };

  const publicToken = randomBytes(24).toString("base64url");
  await prisma.$transaction(async (tx) => {
    await tx.invoice.update({ where: { id: invoiceId }, data: { publicToken } });
    // The token itself is never written to the log.
    await logAudit(tx, { actorId: session.user.id, action: "Replaced the public link", entityType: "Invoice", entityId: invoiceId, detail: invoice.number });
  });
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return { ok: true, url: publicInvoiceUrl(publicToken) };
}
