import type { InvoiceStatus } from "@/generated/prisma/client";
import { toIso, todayIso } from "@/lib/dates";

/** A sent invoice past its due date with money still owing shows as Overdue. It is derived, never stored. */
export function displayStatus(inv: { status: InvoiceStatus; dueDate: Date }): InvoiceStatus | "OVERDUE" {
  if ((inv.status === "SENT" || inv.status === "PARTLY_PAID") && toIso(inv.dueDate) < todayIso()) return "OVERDUE";
  return inv.status;
}

export const INVOICE_FILTERS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "unpaid", label: "Unpaid" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
  { key: "void", label: "Void" },
] as const;
export type InvoiceFilter = (typeof INVOICE_FILTERS)[number]["key"];
