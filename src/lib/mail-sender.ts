import "server-only";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/smtp-secrets";
import type { SmtpAccount } from "@/lib/smtp-transport";

// The one mailbox every invoice email is sent through (Settings > Email sender). There is no shared fallback
// account: until an admin saves a checked mailbox, nothing is sent, and the settings page says so.

export type MailAccount = {
  smtp: SmtpAccount;
  from: { name: string; address: string };
  replyTo: string | null;
  /** "Name <address>", for display. */
  header: string;
};

export function senderHeader(name: string, address: string): string {
  return `${name} <${address}>`;
}

export async function getMailAccount(): Promise<MailAccount | null> {
  const row = await prisma.mailSettings.findUnique({ where: { id: "gemz" } });
  if (!row) return null;
  return {
    smtp: { host: row.host, port: row.port, username: row.username, password: decryptSecret(row.encryptedPassword) },
    from: { name: row.fromName, address: row.fromEmail },
    replyTo: row.replyTo,
    header: senderHeader(row.fromName, row.fromEmail),
  };
}
