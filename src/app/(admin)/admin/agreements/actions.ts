"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { firstOnOrAfter, netAmount, resolveMilestones, type Cycle, type DiscountKind } from "@/lib/agreements";
import { logAudit } from "@/lib/audit";
import { generateDueInvoices, type BillingRun } from "@/lib/billing";
import { requireBillingEditor } from "@/lib/dal";
import { toDbDate, toIso, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { agreementFieldErrors, agreementSchema, type AgreementInput } from "@/lib/validation";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; fields?: Record<string, string> };

const NOT_FOUND = { ok: false, error: "That agreement no longer exists." } as const;

type Parsed = ReturnType<typeof agreementSchema.parse>;

/** Validates, checks the client and product exist, and turns the stages into money. */
async function prepare(input: AgreementInput): Promise<Result<{ data: Parsed; stages: { amount: Decimal }[] }>> {
  const parsed = agreementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: agreementFieldErrors(parsed.error) };
  const d = parsed.data;
  const [client, product] = await Promise.all([
    prisma.client.findUnique({ where: { id: d.clientId }, select: { isArchived: true } }),
    prisma.product.findUnique({ where: { id: d.productId }, select: { isActive: true } }),
  ]);
  if (!client) return { ok: false, error: "Choose a client.", fields: { clientId: "That client no longer exists." } };
  if (client.isArchived) return { ok: false, error: "That client is archived.", fields: { clientId: "Restore the client before billing them." } };
  if (!product) return { ok: false, error: "Choose a product.", fields: { productId: "That product no longer exists." } };

  let stages: { amount: Decimal }[] = [];
  if (d.milestones.length > 0) {
    const net = netAmount(d.amount, d.discountType as DiscountKind, d.discountValue);
    const resolved = resolveMilestones(net, d.milestones.map((m) => ({ kind: m.kind, value: m.value })));
    if (!resolved.ok) return { ok: false, error: resolved.error, fields: { milestones: `${resolved.error} They add up to ${resolved.total.toFixed(2)}; they should add up to ${net.toFixed(2)}.` } };
    stages = resolved.amounts.map((amount) => ({ amount }));
  }
  return { ok: true, data: d, stages };
}

/** Where billing stands after a save: the first stage still to bill, else the first cycle date on or after the start. */
function nextDate(d: Parsed, billedStages: Set<number>): string | null {
  if (d.milestones.length > 0) {
    const open = d.milestones.filter((_, i) => !billedStages.has(i)).map((m) => m.billingDate).sort();
    return open[0] ?? null;
  }
  return firstOnOrAfter(d.startDate, d.cycle as Cycle, d.startDate, d.endDate);
}

function stageRows(d: Parsed, stages: { amount: Decimal }[]) {
  return d.milestones.map((m, i) => ({
    position: i + 1,
    label: m.label,
    percent: m.kind === "PERCENT" ? m.value : null,
    fixedAmount: m.kind === "FIXED" ? m.value : null,
    amount: stages[i].amount.toFixed(2),
    billingDate: toDbDate(m.billingDate),
  }));
}

function core(d: Parsed) {
  return {
    title: d.title,
    amount: d.amount,
    currency: d.currency,
    cycle: d.cycle,
    startDate: toDbDate(d.startDate),
    endDate: d.endDate ? toDbDate(d.endDate) : null,
    discountType: d.discountType,
    discountValue: d.discountType === "NONE" ? null : d.discountValue,
    autoSend: d.autoSend,
    notes: d.notes,
  };
}

export async function createAgreementAction(input: AgreementInput): Promise<Result<{ id: string }>> {
  const session = await requireBillingEditor();
  const prep = await prepare(input);
  if (!prep.ok) return prep;
  const { data: d, stages } = prep;
  const next = nextDate(d, new Set());

  const created = await prisma.$transaction(async (tx) => {
    const a = await tx.agreement.create({
      data: { ...core(d), clientId: d.clientId, productId: d.productId, nextBillingDate: next ? toDbDate(next) : null, milestones: { create: stageRows(d, stages) } },
    });
    await logAudit(tx, { actorId: session.user.id, action: "Created agreement", entityType: "Agreement", entityId: a.id, detail: `${d.title}: ${d.currency} ${d.amount}, ${d.cycle}` });
    return a;
  });
  revalidatePath("/admin/agreements");
  revalidatePath(`/admin/clients/${d.clientId}`);
  return { ok: true, id: created.id };
}

/**
 * Edits an agreement. The client never changes. Once an invoice exists, the product, cycle, start date and stages are
 * locked so history stays true to what was agreed; price, discount, end date, notes and auto-send still change, and
 * apply to invoices raised from now on.
 */
export async function updateAgreementAction(id: string, input: AgreementInput): Promise<Result> {
  const session = await requireBillingEditor();
  const prep = await prepare(input);
  if (!prep.ok) return prep;
  const { data: d, stages } = prep;

  const result = await prisma.$transaction(async (tx): Promise<Result> => {
    const before = await tx.agreement.findUnique({ where: { id }, include: { milestones: { orderBy: { position: "asc" } }, _count: { select: { invoices: true } } } });
    if (!before) return NOT_FOUND;
    if (before.clientId !== d.clientId) return { ok: false, error: "An agreement can't be moved to another client. End it and create a new one." };
    if (before.status === "ENDED") return { ok: false, error: "An ended agreement can't be changed." };

    const billed = before._count.invoices > 0;
    const start = toIso(before.startDate);
    if (billed) {
      if (d.productId !== before.productId || d.cycle !== before.cycle || d.startDate !== start) {
        return { ok: false, error: "Invoices exist, so the product, cycle and start date are locked.", fields: { cycle: "Locked once an invoice exists." } };
      }
      const stagesChanged = JSON.stringify(before.milestones.map((m) => [m.label, m.amount.toFixed(2), toIso(m.billingDate)])) !== JSON.stringify(d.milestones.map((m, i) => [m.label, stages[i].amount.toFixed(2), m.billingDate]));
      if (stagesChanged && before.milestones.some((m) => m.invoiceId)) {
        return { ok: false, error: "A stage has already been billed, so the stages can't change.", fields: { milestones: "Locked once a stage is billed." } };
      }
    }

    let next: string | null;
    if (billed && d.milestones.length === 0) {
      // Keep the running schedule; only an earlier end date can stop it.
      const current = before.nextBillingDate ? toIso(before.nextBillingDate) : null;
      next = current && (!d.endDate || current <= d.endDate) ? current : null;
    } else {
      const billedStages = new Set(before.milestones.map((m, i) => (m.invoiceId ? i : -1)).filter((i) => i >= 0));
      next = nextDate(d, billedStages);
    }

    await tx.agreement.update({ where: { id }, data: { ...core(d), productId: d.productId, nextBillingDate: next ? toDbDate(next) : null } });
    if (!before.milestones.some((m) => m.invoiceId)) {
      await tx.agreementMilestone.deleteMany({ where: { agreementId: id } });
      if (d.milestones.length) await tx.agreementMilestone.createMany({ data: stageRows(d, stages).map((r) => ({ ...r, agreementId: id })) });
    }

    const changes: string[] = [];
    if (before.amount.toFixed(2) !== new Decimal(d.amount).toFixed(2)) changes.push(`amount ${before.amount.toFixed(2)} to ${new Decimal(d.amount).toFixed(2)}`);
    if (before.discountType !== d.discountType || (before.discountValue?.toFixed(2) ?? "") !== (d.discountType === "NONE" ? "" : new Decimal(d.discountValue).toFixed(2))) changes.push("discount");
    if (before.autoSend !== d.autoSend) changes.push(`auto-send ${d.autoSend ? "on" : "off"}`);
    if ((before.endDate ? toIso(before.endDate) : null) !== d.endDate) changes.push(`end date ${d.endDate ?? "removed"}`);
    if (before.title !== d.title) changes.push("title");
    await logAudit(tx, { actorId: session.user.id, action: "Updated agreement", entityType: "Agreement", entityId: id, detail: `${before.title}: ${changes.join(", ") || "details"}. Applies to invoices from now on.` });
    return { ok: true };
  });
  if (result.ok) {
    revalidatePath("/admin/agreements");
    revalidatePath(`/admin/agreements/${id}`);
    revalidatePath(`/admin/clients/${d.clientId}`);
  }
  return result;
}

/** Pause, resume or end. Pausing stops new invoices; resuming skips the dates missed meanwhile; ending is final. */
export async function setAgreementStatusAction(id: string, action: "pause" | "resume" | "end"): Promise<Result> {
  const session = await requireBillingEditor();
  const result = await prisma.$transaction(async (tx): Promise<Result> => {
    const a = await tx.agreement.findUnique({ where: { id }, include: { milestones: true } });
    if (!a) return NOT_FOUND;
    if (a.status === "ENDED") return { ok: false, error: "This agreement has already ended." };
    const today = todayIso();

    if (action === "pause") {
      if (a.status !== "ACTIVE") return { ok: false, error: "This agreement is already paused." };
      await tx.agreement.update({ where: { id }, data: { status: "PAUSED" } });
    } else if (action === "resume") {
      if (a.status !== "PAUSED") return { ok: false, error: "This agreement isn't paused." };
      let next: string | null;
      if (a.milestones.length > 0) next = a.milestones.filter((m) => !m.invoiceId).map((m) => toIso(m.billingDate)).sort()[0] ?? null;
      else if (a.cycle === "ONE_OFF") next = a.nextBillingDate ? toIso(a.nextBillingDate) : null;
      else next = firstOnOrAfter(toIso(a.startDate), a.cycle, today, a.endDate ? toIso(a.endDate) : null);
      await tx.agreement.update({ where: { id }, data: { status: "ACTIVE", nextBillingDate: next ? toDbDate(next) : null } });
    } else {
      const end = a.endDate && toIso(a.endDate) < today ? toIso(a.endDate) : today;
      await tx.agreement.update({ where: { id }, data: { status: "ENDED", endDate: toDbDate(end), nextBillingDate: null } });
    }
    const label = { pause: "Paused agreement", resume: "Resumed agreement", end: "Ended agreement" }[action];
    await logAudit(tx, { actorId: session.user.id, action: label, entityType: "Agreement", entityId: id, detail: a.title });
    return { ok: true };
  });
  if (result.ok) {
    revalidatePath("/admin/agreements");
    revalidatePath(`/admin/agreements/${id}`);
  }
  return result;
}

/** One sentence for a toast: what a billing run did. */
function summarise(run: BillingRun): string {
  if (run.created === 0) return run.agreements.find((a) => a.skipped)?.skipped ?? "Nothing was due.";
  const emailed = run.agreements.flatMap((a) => a.invoices).filter((i) => i.sending === "emailed").length;
  const drafts = run.created - run.sent;
  const parts = [`Created ${run.created} invoice${run.created === 1 ? "" : "s"}`];
  if (emailed) parts.push(`${emailed} sent to the client`);
  if (drafts) parts.push(`${drafts} waiting as ${drafts === 1 ? "a draft" : "drafts"} for review`);
  return parts.join(", ") + ".";
}

export type BillResult = { ok: true; message: string; problems: string[] } | { ok: false; error: string };

/** Bills the agreement's next scheduled period now, even if its date hasn't come. */
export async function billAgreementNowAction(id: string): Promise<BillResult> {
  const session = await requireBillingEditor();
  const run = await generateDueInvoices({ actorId: session.user.id, agreementId: id, force: true });
  revalidatePath("/admin/agreements");
  revalidatePath(`/admin/agreements/${id}`);
  revalidatePath("/admin/invoices");
  const failed = run.agreements.find((a) => a.error);
  if (failed?.error) return { ok: false, error: failed.error };
  return { ok: true, message: summarise(run), problems: run.problems };
}

/** Bills every active agreement whose date has come. */
export async function billAllDueAction(): Promise<BillResult> {
  const session = await requireBillingEditor();
  const run = await generateDueInvoices({ actorId: session.user.id });
  revalidatePath("/admin/agreements");
  revalidatePath("/admin/invoices");
  return { ok: true, message: summarise(run), problems: run.problems };
}
