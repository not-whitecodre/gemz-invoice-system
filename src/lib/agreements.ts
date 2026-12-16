import Decimal from "decimal.js";
import { addDays } from "@/lib/dates";

// Client-safe and pure: used by the agreement form (live figures) and by the server (the figures that are stored).
export const CYCLES = ["ONE_OFF", "MONTHLY", "QUARTERLY", "ANNUALLY"] as const;
export type Cycle = (typeof CYCLES)[number];
export const CYCLE_LABEL: Record<Cycle, string> = { ONE_OFF: "One-off", MONTHLY: "Monthly", QUARTERLY: "Quarterly", ANNUALLY: "Annually" };
const STEP: Record<Cycle, number> = { ONE_OFF: 0, MONTHLY: 1, QUARTERLY: 3, ANNUALLY: 12 };

export const DISCOUNT_TYPES = ["NONE", "PERCENT", "FIXED"] as const;
export type DiscountKind = (typeof DISCOUNT_TYPES)[number];

export const STATUS_LABEL = { ACTIVE: "Active", PAUSED: "Paused", ENDED: "Ended" } as const;

const dec = (v: string) => {
  try {
    return v === "" || v === "." ? new Decimal(0) : new Decimal(v);
  } catch {
    return new Decimal(0);
  }
};

/** The discount in money for one invoice of `amount`. Never more than the amount itself. */
export function discountAmount(amount: string, type: DiscountKind, value: string): Decimal {
  const a = dec(amount);
  if (type === "PERCENT") return a.times(dec(value)).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (type === "FIXED") return Decimal.min(dec(value), a);
  return new Decimal(0);
}

/** What the client pays per invoice (or in total, for a one-off) after the discount, before tax. */
export const netAmount = (amount: string, type: DiscountKind, value: string) => dec(amount).minus(discountAmount(amount, type, value));

// ---- Dates ("YYYY-MM-DD") ----
const daysIn = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** The n-th billing date (n = 0 is the start date). Anchored to the start day, so a 31st start bills on the last day of shorter months. */
export function occurrence(startIso: string, cycle: Cycle, n: number): string {
  const [y, m, d] = startIso.split("-").map(Number);
  const months = m - 1 + STEP[cycle] * n;
  const year = y + Math.floor(months / 12);
  const month0 = ((months % 12) + 12) % 12;
  const day = Math.min(d, daysIn(year, month0));
  return `${year}-${String(month0 + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The first billing date that is on or after `fromIso`, or null if it falls after the end date (or the cycle is one-off). */
export function firstOnOrAfter(startIso: string, cycle: Cycle, fromIso: string, endIso: string | null): string | null {
  if (cycle === "ONE_OFF") return startIso >= fromIso && (!endIso || startIso <= endIso) ? startIso : null;
  let n = 0;
  let date = startIso;
  while (date < fromIso && n < 2400) date = occurrence(startIso, cycle, ++n);
  return endIso && date > endIso ? null : date;
}

/** The billing date after `currentIso`, or null for a one-off or when it would pass the end date. */
export function nextAfter(startIso: string, cycle: Cycle, currentIso: string, endIso: string | null): string | null {
  if (cycle === "ONE_OFF") return null;
  let n = 0;
  while (occurrence(startIso, cycle, n) <= currentIso && n < 2400) n++;
  const next = occurrence(startIso, cycle, n);
  return endIso && next > endIso ? null : next;
}

/** The last day of the period that starts on `periodStartIso` (the day before the next billing date). */
export function periodEnd(startIso: string, cycle: Cycle, periodStartIso: string): string {
  if (cycle === "ONE_OFF") return periodStartIso;
  let n = 0;
  while (occurrence(startIso, cycle, n) <= periodStartIso && n < 2400) n++;
  return addDays(occurrence(startIso, cycle, n), -1);
}

// ---- Milestones ----
export type MilestoneInput = { kind: "PERCENT" | "FIXED"; value: string };

/**
 * Turns each stage into money. Percent stages are a share of `net` (the amount after discount); fixed stages are as
 * typed. The stages must add up to `net`. Rounding pennies from percents (three stages of 33.33%) are put on the last
 * percent stage, so a split that is meant to be 100% always lands exactly.
 */
export function resolveMilestones(net: Decimal, items: MilestoneInput[]): { ok: true; amounts: Decimal[] } | { ok: false; error: string; total: Decimal } {
  const amounts = items.map((m) => (m.kind === "PERCENT" ? net.times(dec(m.value)).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : dec(m.value)));
  const total = amounts.reduce((t, a) => t.plus(a), new Decimal(0));
  const diff = net.minus(total);
  if (!diff.isZero()) {
    const percentIdx = items.map((m) => m.kind).lastIndexOf("PERCENT");
    const percentCount = items.filter((m) => m.kind === "PERCENT").length;
    if (percentIdx >= 0 && diff.abs().lte(new Decimal("0.01").times(percentCount))) amounts[percentIdx] = amounts[percentIdx].plus(diff);
    else return { ok: false, error: "The stages must add up to the agreed amount after discount.", total };
  }
  if (amounts.some((a) => a.lte(0))) return { ok: false, error: "Every stage must be more than zero.", total };
  return { ok: true, amounts };
}
