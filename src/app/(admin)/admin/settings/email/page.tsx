import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { smtpEncryptionConfigured } from "@/lib/smtp-secrets";
import { MailSenderForm } from "./mail-sender-form";
import { connection } from "next/server";

export const metadata = { title: "Email sender" };

export const instant = false;

export default async function EmailSenderPage() {
  await connection();
  await requireAdmin();
  const row = await prisma.mailSettings.findUnique({ where: { id: "gemz" } });

  return (
    <>
      <PageHeader
        title="Email sender"
        description="Connect the mailbox invoices and reminders are sent from. Until one is saved, no email is sent."
      />
      <MailSenderForm
        encryptionReady={smtpEncryptionConfigured()}
        saved={
          row
            ? {
                host: row.host,
                port: row.port,
                username: row.username,
                fromEmail: row.fromEmail,
                fromName: row.fromName,
                replyTo: row.replyTo ?? "",
                verifiedAt: row.verifiedAt.toISOString(),
              }
            : null
        }
      />
    </>
  );
}
