import "server-only";
import { resolve4, resolve6 } from "node:dns/promises";
import { isIP } from "node:net";
import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { isPublicMailAddress } from "@/lib/smtp-config";

export type SmtpAccount = { host: string; port: number; username: string; password: string };
export type OutgoingMail = { from: { name: string; address: string }; to: string; subject: string; html: string; text?: string; replyTo?: string | null; attachments?: { filename: string; content: Buffer; contentType: string }[] };

/** A failure already worded for a person. `short` fits after a colon in a toast ("Invite not sent: mailbox sign-in failed."). */
export class SmtpFailure extends Error {
  constructor(message: string, readonly short: string) {
    super(message);
    this.name = "SmtpFailure";
  }
}

export function smtpFailure(error: unknown, operation: "send" | "verify"): SmtpFailure {
  if (error instanceof SmtpFailure) return error;
  const f = error as { code?: string; responseCode?: number } | null;
  if (f?.code === "EAUTH") return new SmtpFailure("The mailbox rejected the username or password. Check them, or use an app password if your provider requires one.", "mailbox sign-in failed");
  if (f?.code === "ETIMEDOUT" || f?.code === "ECONNECTION" || f?.code === "EDNS" || f?.code === "ECONNREFUSED") return new SmtpFailure("Couldn't reach the mail server. Check the server address and port.", "mail server unreachable");
  if (f?.code === "ESOCKET" || f?.code === "ETLS") return new SmtpFailure("The secure connection to the mail server failed. Check the server address, port and connection type.", "secure connection failed");
  if (f?.responseCode && f.responseCode >= 400 && f.responseCode < 500) return new SmtpFailure("The mail server is busy or limiting how many emails can be sent. Try again later.", "mail server is limiting sends");
  return operation === "verify"
    ? new SmtpFailure("The connection couldn't be verified. Check the server address, port and sign-in details.", "connection couldn't be verified")
    : new SmtpFailure("The mail server refused the email. Check that this mailbox may send from the sender address and to this recipient.", "mail server refused it");
}

async function resolvePublicHost(host: string): Promise<string> {
  const results = await Promise.allSettled([resolve4(host), resolve6(host)]);
  const addresses = results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((a) => typeof a === "string" && isIP(a) !== 0);
  if (!addresses.length) throw new SmtpFailure("Couldn't find that mail server. Check the server address.", "mail server not found");
  if (!addresses.every(isPublicMailAddress)) throw new SmtpFailure("Mail servers must be on the public internet. Private networks aren't allowed.", "mail server isn't public");
  return addresses[0];
}

async function transportFor(account: SmtpAccount) {
  // The checked address is the one connected to (no second lookup), while the name is still used to verify the certificate.
  const address = await resolvePublicHost(account.host);
  // forceAuth is supported by nodemailer but missing from its type definitions. Without it, verify() can succeed on a
  // server that never advertises AUTH, which would report a sign-in that was never tested.
  const options: SMTPTransport.Options & { forceAuth: boolean } = {
    host: address,
    port: account.port,
    secure: account.port === 465,
    requireTLS: account.port === 587,
    tls: { servername: account.host, rejectUnauthorized: true, minVersion: "TLSv1.2" },
    auth: { user: account.username, pass: account.password },
    forceAuth: true,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
    disableFileAccess: true,
    disableUrlAccess: true,
    logger: false,
    debug: false,
  };
  return nodemailer.createTransport(options);
}

/** Checks the secure connection and the sign-in only. No email is sent. */
export async function verifySmtp(account: SmtpAccount): Promise<void> {
  const transport = await transportFor(account);
  try {
    await transport.verify();
  } catch (error) {
    throw smtpFailure(error, "verify");
  } finally {
    transport.close();
  }
}

export async function sendSmtp(account: SmtpAccount, mail: OutgoingMail): Promise<void> {
  const transport = await transportFor(account);
  try {
    const sent = await transport.sendMail({
      from: mail.from,
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      ...(mail.attachments?.length ? { attachments: mail.attachments } : {}),
      ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
    });
    if (!sent.accepted?.length || sent.rejected?.length) throw new SmtpFailure("The mail server didn't accept the recipient's address.", "address was refused");
  } catch (error) {
    // The server's own reply can echo addresses or credentials, so only our wording leaves this function.
    throw smtpFailure(error, "send");
  } finally {
    transport.close();
  }
}
