import Decimal from "decimal.js";

/** Spreads an amount over invoices, oldest due first, never giving one more than its balance. Strings in, strings out. */
export function allocateOldestFirst(amount: string, invoices: { id: string; balance: string }[]): Record<string, string> {
  let left: Decimal;
  try {
    left = new Decimal(amount || "0");
  } catch {
    left = new Decimal(0);
  }
  const out: Record<string, string> = {};
  for (const inv of invoices) {
    const give = Decimal.min(left, new Decimal(inv.balance));
    out[inv.id] = give.gt(0) ? give.toFixed(2) : "";
    left = left.minus(give);
  }
  return out;
}
