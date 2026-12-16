import Decimal from "decimal.js";
import { csvResponse, num, toCsv, type Cell } from "@/lib/csv";
import { getStaffApiAccess } from "@/lib/dal";
import { todayIso, toDbDate, toIso } from "@/lib/dates";
import { parseInvoiceFilters } from "@/lib/invoice-filters";
import { displayStatus } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";

const MAX_ROWS = 50_000;
const day = (d: Date | null) => (d ? toIso(d) : "");
const owing = (total: { toString(): string }, paid: { toString(): string }) => new Decimal(total.toString()).minus(paid.toString()).toFixed(2);
const STATUS_LABEL: Record<string, string> = { DRAFT: "Draft", SENT: "Sent", PARTLY_PAID: "Part paid", PAID: "Paid", OVERDUE: "Overdue", VOID: "Void" };
const METHOD_LABEL: Record<string, string> = { BANK_TRANSFER: "Bank transfer", CARD: "Card", CASH: "Cash", CHEQUE: "Cheque", OTHER: "Other" };

// Any signed-in staff member can download. The files hold the same figures they can already see on screen.
export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const access = await getStaffApiAccess();
  if (!access.authorized) return new Response("Sign in to download this.", { status: access.status });
  const { kind } = await ctx.params;
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const today = todayIso();

  if (kind === "invoices") {
    const { where } = parseInvoiceFilters(sp);
    const rows = await prisma.invoice.findMany({ where, orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }], take: MAX_ROWS, include: { client: { select: { name: true } }, agreement: { select: { title: true } } } });
    const body = toCsv(
      ["Number", "Status", "Client", "Currency", "Issue date", "Due date", "Subtotal", "Tax", "Total", "Paid", "Balance due", "Exchange rate (NGN per 1)", "Client TIN", "Reference", "Agreement", "Sent on"],
      rows.map((i): Cell[] => [i.number, STATUS_LABEL[displayStatus(i)], i.billToName || i.client.name, i.currency, day(i.issueDate), day(i.dueDate), num(i.subtotal), num(i.taxTotal), num(i.total), num(i.amountPaid), num(i.status === "DRAFT" || i.status === "VOID" ? "0.00" : owing(i.total, i.amountPaid)), num(i.exchangeRate), i.billToTin, i.externalReference, i.agreement?.title, day(i.sentAt)]),
    );
    return csvResponse(`gemz-invoices-${today}.csv`, body);
  }

  if (kind === "payments") {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from : undefined;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to : undefined;
    const rows = await prisma.payment.findMany({
      where: { ...((from || to) && { paidAt: { ...(from && { gte: toDbDate(from) }), ...(to && { lte: toDbDate(to) }) } }) },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: MAX_ROWS,
      include: { invoice: { select: { number: true, currency: true, billToName: true, client: { select: { name: true } } } }, recordedBy: { select: { name: true } } },
    });
    const body = toCsv(
      ["Date paid", "Invoice", "Client", "Currency", "Amount", "Method", "Reference", "Note", "Status", "Reversed on", "Reversal reason", "Recorded by", "Batch"],
      rows.map((p): Cell[] => [day(p.paidAt), p.invoice.number, p.invoice.billToName || p.invoice.client.name, p.invoice.currency, num(p.amount), METHOD_LABEL[p.method], p.reference, p.note, p.reversedAt ? "Reversed" : "Received", day(p.reversedAt), p.reversalNote, p.recordedBy?.name, p.batchId]),
    );
    return csvResponse(`gemz-payments-${today}.csv`, body);
  }

  if (kind === "clients") {
    const rows = await prisma.client.findMany({ orderBy: { name: "asc" }, take: MAX_ROWS, include: { contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 } } });
    const body = toCsv(
      ["Name", "Legal name", "TIN", "Email", "Phone", "Address", "City", "State", "Country", "Default currency", "Primary contact", "Contact email", "Archived"],
      rows.map((c): Cell[] => [c.name, c.legalName, c.tin, c.email, c.phone, c.addressLine, c.city, c.state, c.country, c.currency, c.contacts[0]?.name, c.contacts[0]?.email, c.isArchived ? "Yes" : "No"]),
    );
    return csvResponse(`gemz-clients-${today}.csv`, body);
  }

  if (kind === "ageing") {
    // One row per unpaid invoice, oldest first within each currency, so each currency can be totalled on its own.
    const rows = await prisma.invoice.findMany({ where: { status: { in: ["SENT", "PARTLY_PAID"] } }, orderBy: [{ currency: "asc" }, { dueDate: "asc" }], take: MAX_ROWS, include: { client: { select: { name: true } } } });
    const now = new Date(`${today}T00:00:00Z`).getTime();
    const body = toCsv(
      ["Currency", "Invoice", "Client", "Issue date", "Due date", "Days past due", "Age group", "Total", "Paid", "Balance due"],
      rows.map((i): Cell[] => {
        const late = Math.max(0, Math.round((now - i.dueDate.getTime()) / 86_400_000));
        const group = late === 0 ? "Not yet due" : late <= 30 ? "1 to 30 days" : late <= 60 ? "31 to 60 days" : "Over 60 days";
        return [i.currency, i.number, i.billToName || i.client.name, day(i.issueDate), day(i.dueDate), num(String(late)), group, num(i.total), num(i.amountPaid), num(owing(i.total, i.amountPaid))];
      }),
    );
    return csvResponse(`gemz-ageing-${today}.csv`, body);
  }

  return new Response("Unknown export.", { status: 404 });
}
