// Money and dates. Amounts arrive from Prisma as Decimal; format from the string so nothing passes through a float.
const SYMBOL: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

export function formatMoney(amount: { toString(): string } | string | number, currency: string): string {
  const [whole, frac = ""] = amount.toString().split(".");
  const negative = whole.startsWith("-");
  const digits = negative ? whole.slice(1) : whole;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const symbol = SYMBOL[currency] ?? `${currency} `;
  return `${negative ? "-" : ""}${symbol}${grouped}.${(frac + "00").slice(0, 2)}`;
}

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(date));
}

/** Plain "NGN 1,500,000.00" for places a currency symbol can't be drawn (the PDF's built-in font has no naira sign). */
export function formatMoneyCode(amount: { toString(): string } | string, currency: string): string {
  return `${currency} ${formatMoney(amount, "").trim()}`;
}
