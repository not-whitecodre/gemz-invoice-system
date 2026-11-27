// Calendar dates travel as "YYYY-MM-DD" strings and are stored in @db.Date columns (UTC midnight).
const LAGOS = "Africa/Lagos";

/** Today in Lagos as "YYYY-MM-DD" (the business runs on Lagos time, not the server's). */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const toDbDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  const d = toDbDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}
