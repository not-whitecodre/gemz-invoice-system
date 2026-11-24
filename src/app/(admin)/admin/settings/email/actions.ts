"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/dal";
import { logAudit } from "@/lib/audit";
import { deliverEmail, testEmail } from "@/lib/email";
import { getMailAccount, senderHeader } from "@/lib/mail-sender";
import { prisma } from "@/lib/prisma";
import { validateSmtpSettings, type SmtpSettingsInput } from "@/lib/smtp-config";
import { checkTicketIsValid, decryptSecret, encryptSecret, issueCheckTicket } from "@/lib/smtp-secrets";
import { SmtpFailure, verifySmtp } from "@/lib/smtp-transport";

// Server actions return a result instead of throwing: a thrown message is hidden in production builds.
export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(error: unknown, fallback: string): { ok: false; error: string } {
  if (error instanceof SmtpFailure || error instanceof Error) return { ok: false, error: error.message || fallback };
  return { ok: false, error: fallback };
}

/** A blank password means "keep the saved one". */
async function effectiveSettings(input: SmtpSettingsInput) {
  let password = typeof input?.password === "string" ? input.password : "";
  if (!password) {
    const saved = await prisma.mailSettings.findUnique({ where: { id: "gemz" }, select: { encryptedPassword: true } });
    if (!saved) throw new Error("Enter the mailbox password.");
    password = decryptSecret(saved.encryptedPassword);
  }
  return validateSmtpSettings({ ...input, password });
}

// Step 1: checks the secure connection and the sign-in. No email is sent. A pass returns a ticket that Save requires
// and that is only good for these exact settings for 10 minutes.
export async function checkConnectionAction(input: SmtpSettingsInput): Promise<ActionResult<{ ticket: string }>> {
  try {
    await requireAdmin();
    const s = await effectiveSettings(input);
    await verifySmtp({ host: s.host, port: s.port, username: s.username, password: s.password });
    return { ok: true, ticket: issueCheckTicket(s) };
  } catch (error) {
    return fail(error, "The connection couldn't be checked.");
  }
}

// Step 2: saves settings that passed the check, with one audit entry (before and after, never the password).
export async function saveSettingsAction(input: SmtpSettingsInput, ticket: string): Promise<ActionResult> {
  try {
    const session = await requireAdmin();
    const s = await effectiveSettings(input);
    if (!checkTicketIsValid(ticket, s)) throw new Error("These settings need a new connection check. Select Check connection, then save.");

    const saved = await prisma.mailSettings.findUnique({ where: { id: "gemz" } });
    const show = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "(none)" : `"${v}"`);
    const changes: string[] = [];
    const diff = (label: string, before: string | number | null | undefined, after: string | number) => {
      if ((before ?? "") !== after) changes.push(`${label}: ${show(before)} → ${show(after)}`);
    };
    diff("Mail server", saved?.host, s.host);
    diff("Port", saved?.port, s.port);
    diff("Username", saved?.username, s.username);
    if (input.password) changes.push("Password: changed");
    diff("Sender address", saved?.fromEmail, s.fromEmail);
    diff("Sender name", saved?.fromName, s.fromName);
    diff("Reply-to", saved?.replyTo, s.replyTo);
    if (!saved) changes.unshift("Mailbox set up");

    const data = {
      host: s.host,
      port: s.port,
      username: s.username,
      encryptedPassword: input.password || !saved ? encryptSecret(s.password) : saved.encryptedPassword,
      fromName: s.fromName,
      fromEmail: s.fromEmail,
      replyTo: s.replyTo || null,
      verifiedAt: new Date(),
      updatedById: session.user.id,
    };
    await prisma.$transaction(async (tx) => {
      await tx.mailSettings.upsert({ where: { id: "gemz" }, create: { id: "gemz", ...data }, update: data });
      await logAudit(tx, {
        actorId: session.user.id,
        action: "Updated email settings",
        entityType: "MailSettings",
        entityId: "gemz",
        detail: changes.length ? changes.join("; ") : "Checked again, nothing changed.",
      });
    });
    revalidatePath("/admin/settings/email");
    return { ok: true };
  } catch (error) {
    return fail(error, "Couldn't save the email settings.");
  }
}

// Sends one message to the signed-in admin through the saved mailbox, so a mailbox that signs in but can't send as
// its sender address is found now and not when the first invoice email fails.
export async function sendTestEmailAction(): Promise<ActionResult<{ sentTo: string }>> {
  try {
    const session = await requireAdmin();
    const to = session.user.email;
    if (!to) throw new Error("Your account has no email address.");
    const account = await getMailAccount();
    if (!account) throw new Error("Set up and save the mailbox first, then send a test.");
    const result = await deliverEmail(to, testEmail({ name: session.user.name ?? "there", senderHeader: senderHeader(account.from.name, account.from.address), replyTo: account.replyTo }));
    await logAudit(prisma, {
      actorId: session.user.id,
      action: result.ok ? "Sent test email" : "Test email not delivered",
      entityType: "MailSettings",
      entityId: "gemz",
      detail: result.ok ? `Sent to ${to}.` : `To ${to}: ${result.shortReason}`,
    });
    if (!result.ok) throw new Error(`Test email not sent: ${result.shortReason}. ${result.error}`);
    return { ok: true, sentTo: to };
  } catch (error) {
    return fail(error, "The test email couldn't be sent.");
  }
}
