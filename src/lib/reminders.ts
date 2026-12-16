import "server-only";
import { publicInvoiceUrl } from "@/lib/app-url";
import { logAudit } from "@/lib/audit";
import { todayIso } from "@/lib/dates";
import { deliverEmail, escapeHtml } from "@/lib/email";
import { loadInvoiceById } from "@/lib/invoice-document";
import { pdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { getMailAccount } from "@/lib/mail-sender";
import { receiptRecipient } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { currentStep, parseSteps, renderTemplate, timingText } from "@/lib/reminder-template";
import { getSettings } from "@/lib/settings";

const DAY = 86_400_000;
const MAX_PER_RUN = 200;
const daysFromDue = (due: Date, today: string) => Math.round((new Date(`${today}T00:00:00Z`).getTime() - due.getTime()) / DAY);

/** Which unpaid invoices are at a reminder step that has not gone out yet. Sends nothing. */
export async function findDueReminders(steps: number[], today = todayIso()) {
  if (steps.length === 0) return [];
  // An invoice can only be at a step once its due date is at least `min step` days away in the past.
  const latestDue = new Date(`${today}T00:00:00Z`);
  latestDue.setUTCDate(latestDue.getUTCDate() - Math.min(...steps));
  const open = await prisma.invoice.findMany({
    where: { status: { in: ["SENT", "PARTLY_PAID"] }, dueDate: { lte: latestDue } },
    select: { id: true, number: true, dueDate: true, clientId: true, emails: { where: { kind: "REMINDER", offsetDays: { not: null } }, select: { offsetDays: true } } },
    orderBy: { dueDate: "asc" },
    take: MAX_PER_RUN * 5,
  });
  const due: { invoiceId: string; number: string | null; step: number; days: number }[] = [];
  for (const inv of open) {
    const days = daysFromDue(inv.dueDate, today);
    const step = currentStep(steps, days);
    if (step === null || inv.emails.some((e) => e.offsetDays === step)) continue;
    due.push({ invoiceId: inv.id, number: inv.number, step, days });
  }
  return due.slice(0, MAX_PER_RUN);
}

type Sent = { ok: true; to: string } | { ok: false; error: string; to?: string };

/** Builds and sends one reminder (the invoice PDF attached) to the client's primary contact. Never throws. */
async function deliverReminder(invoiceId: string): Promise<Sent> {
  try {
    const doc = await loadInvoiceById(invoiceId);
    if (!doc) return { ok: false, error: "The invoice no longer exists." };
    if (doc.status !== "SENT" && doc.status !== "PARTLY_PAID") return { ok: false, error: "Only an unpaid, sent invoice gets a reminder." };
    const to = await receiptRecipient(doc.clientId);
    if (!to) return { ok: false, error: "The client has no email address." };
    const account = await getMailAccount();
    if (!account) return { ok: false, error: "Email isn't set up yet. An admin needs to save a mailbox in Settings > Email sender.", to: to.email };

    const settings = await getSettings();
    const days = daysFromDue(new Date(`${doc.dueIso}T00:00:00Z`), todayIso());
    const url = publicInvoiceUrl(doc.publicToken);
    const values = { client: doc.billTo.name, number: doc.number ?? "", balance: doc.totals.balance, due_date: doc.dueDate, timing: timingText(days), link: url, company: doc.seller.tradingName };
    const subject = renderTemplate(settings.reminderSubject, values);
    const text = renderTemplate(settings.reminderBody, values) + (account.replyTo ? `\n\nQuestions? Reply to ${account.replyTo}.` : "");
    const escaped = escapeHtml(text).replace(escapeHtml(url), `<a href="${escapeHtml(url)}" style="color:#0e637e">${escapeHtml(url)}</a>`);
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1b2a30;font-size:15px;line-height:1.5;max-width:560px;white-space:pre-wrap">${escaped}</div>`;

    const pdf = await renderInvoicePdf(doc);
    const result = await deliverEmail(to.email, { subject, text, html, attachments: [{ filename: pdfFileName(doc), content: pdf, contentType: "application/pdf" }] });
    return result.ok ? { ok: true, to: to.email } : { ok: false, error: result.error, to: to.email };
  } catch {
    return { ok: false, error: "The reminder couldn't be sent." };
  }
}

/** A reminder sent by hand, right now. Recorded like any other email, but not tied to a step. */
export async function sendReminderNow(invoiceId: string, actorId: string | null): Promise<Sent> {
  const result = await deliverReminder(invoiceId);
  if (result.to) {
    await prisma.invoiceEmail.create({ data: { invoiceId, toEmail: result.to, subject: "Payment reminder", kind: "REMINDER", delivered: result.ok, error: result.ok ? null : result.error } });
  }
  await logAudit(prisma, { actorId, action: "Sent payment reminder", entityType: "Invoice", entityId: invoiceId, detail: result.ok ? `To ${result.to}` : `Failed: ${result.error}` });
  return result;
}

export type ReminderRun = { enabled: boolean; sent: number; failed: number; problems: string[] };

/**
 * The scheduled part. Does nothing unless an admin has switched reminders on. Each step goes out once per invoice: the
 * record is claimed before sending (unique per invoice and step), so a second run, or two at once, can't repeat it.
 * A failed reminder is recorded and not retried automatically; staff can send one by hand.
 */
export async function sendDueReminders(actorId: string | null): Promise<ReminderRun> {
  const settings = await getSettings();
  const run: ReminderRun = { enabled: settings.remindersEnabled, sent: 0, failed: 0, problems: [] };
  if (!settings.remindersEnabled) return run;

  for (const item of await findDueReminders(parseSteps(settings.reminderSteps))) {
    try {
      await prisma.invoiceEmail.create({ data: { invoiceId: item.invoiceId, toEmail: "", subject: "Payment reminder", kind: "REMINDER", delivered: false, error: "Sending…", offsetDays: item.step } });
    } catch {
      continue; // another run already claimed this step
    }
    const result = await deliverReminder(item.invoiceId);
    await prisma.invoiceEmail.updateMany({
      where: { invoiceId: item.invoiceId, kind: "REMINDER", offsetDays: item.step },
      data: { toEmail: result.to ?? "(no address)", delivered: result.ok, error: result.ok ? null : result.error },
    });
    await logAudit(prisma, { actorId, action: "Sent payment reminder", entityType: "Invoice", entityId: item.invoiceId, detail: result.ok ? `${item.number}: step ${item.step >= 0 ? "+" : ""}${item.step} days, to ${result.to}` : `${item.number}: failed (${result.error})` });
    if (result.ok) run.sent++;
    else {
      run.failed++;
      run.problems.push(`${item.number}: ${result.error}`);
    }
  }
  return run;
}
