// CSV that opens correctly in Excel: a byte-order mark (so ₦ and accents show), CRLF lines, quoted where needed.
/** A number cell: written as-is, so a negative amount like -5000.00 stays a number. */
export type Num = { num: string };
export const num = (v: { toString(): string } | null | undefined): Num => ({ num: v === null || v === undefined ? "" : v.toString() });
export type Cell = string | null | undefined | Num;

function text(value: string): string {
  // A text cell starting with = + - @ (or a tab/return) could run as a formula when opened in a spreadsheet. Prefix a quote.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(headers: string[], rows: Cell[][]): string {
  const cell = (c: Cell) => (c === null || c === undefined ? "" : typeof c === "string" ? text(c) : c.num);
  return "﻿" + [headers.map((h) => text(h)), ...rows.map((r) => r.map(cell))].map((r) => r.join(",")).join("\r\n") + "\r\n";
}

export function csvResponse(name: string, body: string): Response {
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });
}
