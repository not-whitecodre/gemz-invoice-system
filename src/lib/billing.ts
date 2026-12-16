import "server-only";
import { nextAfter, periodEnd, type Cycle, type DiscountKind, discountAmount } from "@/lib/agreements";
import { logAudit } from "@/lib/audit";
import { addDays, toDbDate, toIso, todayIso } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { loadInvoiceById } from "@/lib/invoice-document";
import { issueInvoiceInTx } from "@/lib/invoice-issue";
import { lineAmounts, sumLines } from "@/lib/invoice-math";
import { emailInvoice } from "@/lib/invoice-send";
import { receiptRecipient } from "@/lib/payments";
import { prisma } from "@/lib/prisma";

export type BilledInvoice = {
  invoiceId: string;
  /** Set once it has been sent. */
  number: string | null;
  /** What happened with automatic sending: not asked for, sent and emailed, sent but the email failed, or left as a draft. */
  sending: "draft" | "emailed" | "email_failed" | "left_as_draft";
  note?: string;
};
export type AgreementBilling = { agreementId: string; title: string; invoices: BilledInvoice[]; skipped?: string; error?: string };
export type BillingRun = { agreements: AgreementBilling[]; created: number; sent: number; problems: string[] };

const MAX_CATCH_UP = 12;

/**
 * Creates the invoices that are due. Each agreement is handled in its own transaction with its row locked, and each
 * invoice period can only exist once (unique agreement + period, or one invoice per stage), so running this twice, or
 * from two places at once, never bills anything twice. Invoices are drafts unless the agreement is set to send
 * automatically. `actorId` is null for the scheduled job. With `agreementId` and `force`, the next scheduled period is
 * billed now even if its date has not come.
 */
export async function generateDueInvoices(opts: { actorId: string | null; agreementId?: string; force?: boolean }): Promise<BillingRun> {
  const today = todayIso();
  const due = await prisma.agreement.findMany({
    where: opts.agreementId ? { id: opts.agreementId } : { status: "ACTIVE", nextBillingDate: { lte: toDbDate(today) } },
    select: { id: true, title: true },
    orderBy: { nextBillingDate: "asc" },
    take: 200,
  });

  const run: BillingRun = { agreements: [], created: 0, sent: 0, problems: [] };
  for (const a of due) {
    const result = await billAgreement(a.id, a.title, today, opts.actorId, !!opts.force);
    run.agreements.push(result);
    run.created += result.invoices.length;
    run.sent += result.invoices.filter((i) => i.number).length;
    if (result.error) run.problems.push(`${a.title}: ${result.error}`);
    for (const i of result.invoices) if (i.note) run.problems.push(`${a.title}: ${i.note}`);
  }
  return run;
}

async function billAgreement(id: string, title: string, today: string, actorId: string | null, force: boolean): Promise<AgreementBilling> {
  try {
    const made = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Agreement" WHERE id = ${id} FOR UPDATE`;
      const a = await tx.agreement.findUnique({
        where: { id },
        include: { product: { select: { taxRate: true } }, client: { select: { isArchived: true } }, milestones: { orderBy: [{ billingDate: "asc" }, { position: "asc" }] } },
      });
      if (!a) return { ids: [] as string[], skipped: "It no longer exists.", autoSend: false };
      if (a.status !== "ACTIVE") return { ids: [], skipped: "It isn't active.", autoSend: false };
      if (!a.nextBillingDate) return { ids: [], skipped: "Nothing left to bill.", autoSend: false };
      if (a.client.isArchived) return { ids: [], skipped: "The client is archived.", autoSend: false };

      const settings = await tx.setting.upsert({ where: { id: "gemz" }, update: {}, create: { id: "gemz" } });
      const taxRate = a.product.taxRate?.toString() ?? settings.defaultTaxRate.toString();
      const cycle = a.cycle as Cycle;
      const startIso = toIso(a.startDate);
      const endIso = a.endDate ? toIso(a.endDate) : null;
      const staged = a.milestones.length > 0;
      const unbilled = a.milestones.filter((m) => !m.invoiceId);
      const discount = discountAmount(a.amount.toString(), a.discountType as DiscountKind, a.discountValue?.toString() ?? "");

      const ids: string[] = [];
      let skipped: string | undefined;
      let next: string | null = toIso(a.nextBillingDate);
      while (next && ids.length < MAX_CATCH_UP && (force ? ids.length === 0 : next <= today)) {
        // What goes on this invoice: [description, unit price] per line, quantity 1, one tax rate.
        let lines: [string, string][];
        let periodStart: Date | null = null;
        const stage = staged ? unbilled.shift() : undefined;
        if (staged) {
          if (!stage) {
            next = null;
            break;
          }
          // A stage's amount is already after discount, so there is no discount line.
          lines = [[`${a.title}: ${stage.label}`, stage.amount.toFixed(2)]];
        } else {
          periodStart = toDbDate(next);
          const label = cycle === "ONE_OFF" ? a.title : `${a.title} (${formatDate(next)} to ${formatDate(periodEnd(startIso, cycle, next))})`;
          lines = [[label, a.amount.toFixed(2)]];
          if (discount.gt(0)) lines.push([a.discountType === "PERCENT" ? `Discount (${a.discountValue?.toString()}%)` : "Discount", discount.negated().toFixed(2)]);
        }
        const totals = sumLines(lines.map(([, price]) => ({ quantity: "1", unitPrice: price, taxRate })));
        if (totals.total.lte(0)) {
          skipped = "The invoice would come to zero or less. Check the price and discount.";
          break;
        }

        const invoice = await tx.invoice.create({
          data: {
            clientId: a.clientId,
            agreementId: a.id,
            periodStart,
            currency: a.currency,
            status: "DRAFT",
            billToName: "",
            issueDate: toDbDate(today),
            dueDate: toDbDate(addDays(today, settings.defaultDueDays)),
            subtotal: totals.subtotal.toFixed(2),
            taxTotal: totals.tax.toFixed(2),
            total: totals.total.toFixed(2),
            createdById: actorId,
            lines: {
              create: lines.map(([description, price], i) => ({
                productId: i === 0 ? a.productId : null,
                position: i + 1,
                description,
                quantity: "1",
                unitPrice: price,
                taxRate,
                lineTotal: lineAmounts({ quantity: "1", unitPrice: price, taxRate }).net.toFixed(2),
              })),
            },
          },
        });
        if (stage) await tx.agreementMilestone.update({ where: { id: stage.id }, data: { invoiceId: invoice.id } });
        await logAudit(tx, { actorId, action: "Created invoice from agreement", entityType: "Invoice", entityId: invoice.id, detail: `${a.title}${stage ? `: ${stage.label}` : ""}, ${a.currency} ${totals.total.toFixed(2)}` });
        ids.push(invoice.id);

        next = staged ? (unbilled[0] ? toIso(unbilled[0].billingDate) : null) : nextAfter(startIso, cycle, next, endIso);
      }

      const finished = next === null;
      await tx.agreement.update({ where: { id }, data: { nextBillingDate: next ? toDbDate(next) : null, ...(finished && ids.length > 0 ? { status: "ENDED" } : {}) } });
      if (ids.length > 0) {
        await logAudit(tx, {
          actorId,
          action: finished ? "Billed final invoice, agreement completed" : "Created invoices",
          entityType: "Agreement",
          entityId: id,
          detail: `${ids.length} invoice${ids.length === 1 ? "" : "s"} created${next ? `, next on ${next}` : ""}`,
        });
      }
      return { ids, skipped, autoSend: a.autoSend && a.currency === "NGN" };
    });

    const invoices: BilledInvoice[] = [];
    for (const invoiceId of made.ids) invoices.push(await finishInvoice(invoiceId, made.autoSend, actorId));
    return { agreementId: id, title, invoices, skipped: made.skipped };
  } catch (error) {
    // One agreement failing must not stop the others. The transaction rolled back, so nothing half-done is left.
    return { agreementId: id, title, invoices: [], error: error instanceof Error ? error.message : "Something went wrong." };
  }
}

/** Sends (and emails) a freshly created draft when its agreement asks for that. Never throws. */
async function finishInvoice(invoiceId: string, autoSend: boolean, actorId: string | null): Promise<BilledInvoice> {
  if (!autoSend) return { invoiceId, number: null, sending: "draft" };
  try {
    const issued = await prisma.$transaction((tx) => issueInvoiceInTx(tx, invoiceId, actorId));
    if (!issued.ok) return { invoiceId, number: null, sending: "left_as_draft", note: `left as a draft: ${issued.error}` };

    const doc = await loadInvoiceById(invoiceId);
    const to = doc ? await receiptRecipient(doc.clientId) : null;
    if (!doc || !to) return { invoiceId, number: issued.number, sending: "email_failed", note: `${issued.number} was sent but the client has no email address.` };
    const mailed = await emailInvoice(doc, [to.email], "", actorId);
    if (!mailed.ok) return { invoiceId, number: issued.number, sending: "email_failed", note: `${issued.number} was sent but not emailed: ${mailed.error}` };
    if (mailed.failed.length > 0) return { invoiceId, number: issued.number, sending: "email_failed", note: `${issued.number} was sent but the email failed: ${mailed.failed[0].reason}` };
    return { invoiceId, number: issued.number, sending: "emailed" };
  } catch {
    return { invoiceId, number: null, sending: "left_as_draft", note: "left as a draft: it couldn't be sent." };
  }
}
