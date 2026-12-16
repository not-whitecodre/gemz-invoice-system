import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { todayIso, toDbDate } from "@/lib/dates";
import { INVOICE_FILTERS, type InvoiceFilter } from "@/lib/invoices";
import { CURRENCIES } from "@/lib/validation";

export type InvoiceSearchParams = { q?: string; status?: string; currency?: string; from?: string; to?: string; client?: string };

const isDay = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : undefined);

function statusWhere(filter: InvoiceFilter): Prisma.InvoiceWhereInput {
  // "Overdue" is sent or part-paid and due before today (Lagos).
  const today = toDbDate(todayIso());
  switch (filter) {
    case "draft": return { status: "DRAFT" };
    case "unpaid": return { status: { in: ["SENT", "PARTLY_PAID"] } };
    case "overdue": return { status: { in: ["SENT", "PARTLY_PAID"] }, dueDate: { lt: today } };
    case "paid": return { status: "PAID" };
    case "void": return { status: "VOID" };
    default: return {};
  }
}

/** The invoice list's filters, read from the URL. The list page and the CSV export both use this, so they always agree. */
export function parseInvoiceFilters(sp: InvoiceSearchParams) {
  const search = (sp.q ?? "").trim().slice(0, 100);
  const filter = (INVOICE_FILTERS.find((f) => f.key === sp.status)?.key ?? "all") as InvoiceFilter;
  const currency = CURRENCIES.find((c) => c === sp.currency);
  const from = isDay(sp.from);
  const to = isDay(sp.to);
  const clientId = sp.client?.slice(0, 40) || undefined;
  const where: Prisma.InvoiceWhereInput = {
    ...statusWhere(filter),
    ...(currency && { currency }),
    ...(clientId && { clientId }),
    ...((from || to) && { issueDate: { ...(from && { gte: toDbDate(from) }), ...(to && { lte: toDbDate(to) }) } }),
    ...(search && {
      OR: [
        { number: { contains: search, mode: "insensitive" } },
        { externalReference: { contains: search, mode: "insensitive" } },
        { client: { name: { contains: search, mode: "insensitive" } } },
      ],
    }),
  };
  return { search, filter, currency, from, to, clientId, where, filtered: !!(search || filter !== "all" || currency || from || to || clientId) };
}
