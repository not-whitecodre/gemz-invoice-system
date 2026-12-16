import "server-only";
import Decimal from "decimal.js";
import { addDays, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

export type Bucket = "current" | "d30" | "d60" | "d90";
export const BUCKET_LABEL: Record<Bucket, string> = { current: "Not yet due", d30: "1 to 30 days late", d60: "31 to 60 days late", d90: "Over 60 days late" };
const BUCKETS: Bucket[] = ["current", "d30", "d60", "d90"];

export type CurrencyFigures = {
  currency: string;
  /** Money still owed on sent and part-paid invoices. */
  outstanding: Decimal;
  invoices: number;
  /** The part of it that is past its due date. */
  overdue: Decimal;
  overdueInvoices: number;
  buckets: Record<Bucket, { amount: Decimal; count: number }>;
  /** Payments received this calendar month (Lagos), after reversals. */
  received: Decimal;
};

const empty = (currency: string): CurrencyFigures => ({
  currency,
  outstanding: new Decimal(0),
  invoices: 0,
  overdue: new Decimal(0),
  overdueInvoices: 0,
  buckets: { current: { amount: new Decimal(0), count: 0 }, d30: { amount: new Decimal(0), count: 0 }, d60: { amount: new Decimal(0), count: 0 }, d90: { amount: new Decimal(0), count: 0 } },
  received: new Decimal(0),
});

/**
 * Receivables and ageing per currency. Currencies are never added together. NGN and USD always appear, even at zero;
 * any other currency appears once it has an unpaid invoice or a payment this month.
 */
export async function getReceivables(): Promise<CurrencyFigures[]> {
  const today = todayIso();
  const monthStart = `${today.slice(0, 7)}-01`;
  const nextMonth = new Date(`${monthStart}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);

  const [owed, received] = await Promise.all([
    prisma.$queryRaw<{ currency: string; bucket: Bucket; amount: { toString(): string }; count: number }[]>`
      SELECT currency,
        CASE WHEN "dueDate" >= ${today}::date THEN 'current'
             WHEN ${today}::date - "dueDate" <= 30 THEN 'd30'
             WHEN ${today}::date - "dueDate" <= 60 THEN 'd60'
             ELSE 'd90' END AS bucket,
        SUM(total - "amountPaid") AS amount, COUNT(*)::int AS count
      FROM "Invoice" WHERE status IN ('SENT', 'PARTLY_PAID') GROUP BY 1, 2`,
    prisma.$queryRaw<{ currency: string; amount: { toString(): string } }[]>`
      SELECT i.currency, SUM(p.amount) AS amount
      FROM "Payment" p JOIN "Invoice" i ON i.id = p."invoiceId"
      WHERE p."reversedAt" IS NULL AND p."paidAt" >= ${monthStart}::date AND p."paidAt" < ${nextMonth.toISOString().slice(0, 10)}::date
      GROUP BY 1`,
  ]);

  const byCurrency = new Map<string, CurrencyFigures>([["NGN", empty("NGN")], ["USD", empty("USD")]]);
  const get = (c: string) => byCurrency.get(c) ?? byCurrency.set(c, empty(c)).get(c)!;
  for (const row of owed) {
    const f = get(row.currency);
    const amount = new Decimal(row.amount.toString());
    f.buckets[row.bucket] = { amount, count: row.count };
    f.outstanding = f.outstanding.plus(amount);
    f.invoices += row.count;
    if (row.bucket !== "current") {
      f.overdue = f.overdue.plus(amount);
      f.overdueInvoices += row.count;
    }
  }
  for (const row of received) get(row.currency).received = new Decimal(row.amount.toString());
  return [...byCurrency.values()];
}

export { BUCKETS };

/** What needs a person: counts and a short list, all cheap queries. */
export async function getAttention() {
  const today = todayIso();
  const since = addDays(today, -14);
  const [overdueList, agreementDrafts, agreementsDue, failedEmails] = await Promise.all([
    prisma.invoice.findMany({
      where: { status: { in: ["SENT", "PARTLY_PAID"] }, dueDate: { lt: new Date(`${today}T00:00:00Z`) } },
      orderBy: { dueDate: "asc" },
      take: 5,
      select: { id: true, number: true, currency: true, total: true, amountPaid: true, dueDate: true, client: { select: { name: true } } },
    }),
    prisma.invoice.count({ where: { status: "DRAFT", agreementId: { not: null } } }),
    prisma.agreement.count({ where: { status: "ACTIVE", nextBillingDate: { lte: new Date(`${today}T00:00:00Z`) } } }),
    prisma.invoiceEmail.findMany({
      where: { delivered: false, sentAt: { gte: new Date(`${since}T00:00:00Z`) }, invoice: { status: { in: ["SENT", "PARTLY_PAID"] } } },
      orderBy: { sentAt: "desc" },
      distinct: ["invoiceId"],
      take: 5,
      select: { invoiceId: true, toEmail: true, kind: true, invoice: { select: { number: true } } },
    }),
  ]);
  return { overdueList, agreementDrafts, agreementsDue, failedEmails };
}
