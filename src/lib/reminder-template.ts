// Client-safe and pure: used by the Reminders settings preview and by the server when it builds the email.
export const PLACEHOLDERS = [
  { key: "client", hint: "the client's name" },
  { key: "number", hint: "the invoice number" },
  { key: "balance", hint: "the amount still owed" },
  { key: "due_date", hint: "the due date" },
  { key: "timing", hint: "for example “due in 3 days” or “7 days overdue”" },
  { key: "link", hint: "the link to view the invoice" },
  { key: "company", hint: "your trading name" },
] as const;

export function renderTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

/** "due in 3 days", "due today", "7 days overdue". `days` is today minus the due date: negative before, positive after. */
export function timingText(days: number): string {
  const n = Math.abs(days);
  const unit = n === 1 ? "day" : "days";
  if (days < 0) return `due in ${n} ${unit}`;
  if (days === 0) return "due today";
  return `${n} ${unit} overdue`;
}

/** "-3,0,7,14" to [-3, 0, 7, 14], sorted, whole numbers only. */
export function parseSteps(value: string): number[] {
  const steps = value.split(",").map((s) => s.trim()).filter((s) => /^-?\d{1,3}$/.test(s)).map(Number);
  return [...new Set(steps)].sort((a, b) => a - b);
}

export function describeStep(step: number): string {
  if (step === 0) return "On the due date";
  return step < 0 ? `${-step} ${step === -1 ? "day" : "days"} before the due date` : `${step} ${step === 1 ? "day" : "days"} after the due date`;
}

/**
 * The step an invoice is at: the latest one whose day has come. Earlier steps that were missed are not sent late, so
 * after a gap the client gets one reminder, not a pile.
 */
export function currentStep(steps: number[], daysFromDue: number): number | null {
  const reached = steps.filter((s) => s <= daysFromDue);
  return reached.length ? Math.max(...reached) : null;
}
