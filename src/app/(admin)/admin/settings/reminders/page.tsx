import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/lib/dal";
import { findDueReminders } from "@/lib/reminders";
import { parseSteps } from "@/lib/reminder-template";
import { getSettings } from "@/lib/settings";
import { RemindersForm } from "./reminders-form";

export const metadata = { title: "Payment reminders" };
export const instant = false;

export default async function RemindersPage() {
  await connection();
  await requireAdmin();
  const s = await getSettings();
  const steps = parseSteps(s.reminderSteps);
  // What the next run would send right now (nothing is sent from here). Shown so switching on never surprises anyone.
  const waiting = (await findDueReminders(steps)).length;
  return (
    <>
      <PageHeader title="Payment reminders" description="Polite emails to the client's primary contact, with the invoice attached. They stop the moment an invoice is paid or voided." />
      <RemindersForm initial={{ enabled: s.remindersEnabled, steps, subject: s.reminderSubject, body: s.reminderBody }} waiting={waiting} />
    </>
  );
}
