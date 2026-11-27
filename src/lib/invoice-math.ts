import Decimal from "decimal.js";

// Pure money maths shared by the browser (live totals while typing) and the server (the totals that are stored).
// Strings in, strings out: nothing passes through a float. Tax is worked out per line, then summed.
export type LineInput = { quantity: string; unitPrice: string; taxRate: string };

const num = (v: string) => {
  try {
    return v === "" || v === "." ? new Decimal(0) : new Decimal(v);
  } catch {
    return new Decimal(0);
  }
};

export function lineAmounts(line: LineInput) {
  const net = num(line.quantity).times(num(line.unitPrice)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const tax = net.times(num(line.taxRate)).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return { net, tax, gross: net.plus(tax) };
}

export function sumLines(lines: LineInput[]) {
  return lines.reduce(
    (t, l) => {
      const { net, tax } = lineAmounts(l);
      return { subtotal: t.subtotal.plus(net), tax: t.tax.plus(tax), total: t.total.plus(net).plus(tax) };
    },
    { subtotal: new Decimal(0), tax: new Decimal(0), total: new Decimal(0) },
  );
}
