import { timingSafeEqual } from "node:crypto";
import { generateDueInvoices } from "@/lib/billing";
import { sendDueReminders } from "@/lib/reminders";

// The scheduled job: creates the invoices that are due, then sends the payment reminders that are due (and sends those whose agreement says so). It is called by the
// host's scheduler with `Authorization: Bearer <CRON_SECRET>`. Vercel Cron adds that header itself when CRON_SECRET is set.
function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 16) return Response.json({ error: "Scheduled billing is not set up: CRON_SECRET is missing or too short." }, { status: 503 });
  if (!authorised(req)) return Response.json({ error: "Unauthorised." }, { status: 401 });
  // Billing first, so an invoice that auto-sends today is not reminded the same day. One failing must not stop the other.
  const run = await generateDueInvoices({ actorId: null });
  const reminders = await sendDueReminders(null).catch(() => ({ enabled: true, sent: 0, failed: 0, problems: ["The reminder step failed to run."] }));
  return Response.json({ created: run.created, sent: run.sent, problems: [...run.problems, ...reminders.problems], reminders: { enabled: reminders.enabled, sent: reminders.sent, failed: reminders.failed }, agreements: run.agreements.map((a) => ({ id: a.agreementId, created: a.invoices.length, skipped: a.skipped, error: a.error })) }, { headers: { "Cache-Control": "no-store" } });
}
