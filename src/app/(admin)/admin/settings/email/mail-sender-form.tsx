"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkConnectionAction, saveSettingsAction, sendTestEmailAction } from "./actions";

type Saved = { host: string; port: number; username: string; fromEmail: string; fromName: string; replyTo: string; verifiedAt: string };

export function MailSenderForm({ saved, encryptionReady }: { saved: Saved | null; encryptionReady: boolean }) {
  const router = useRouter();
  const [checking, startCheck] = useTransition();
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();

  const [host, setHost] = useState(saved?.host ?? "");
  const [port, setPort] = useState(saved?.port ?? 587);
  const [username, setUsername] = useState(saved?.username ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fromEmail, setFromEmail] = useState(saved?.fromEmail ?? "");
  const [fromName, setFromName] = useState(saved?.fromName ?? "Gemz Software");
  const [replyTo, setReplyTo] = useState(saved?.replyTo ?? "");
  // A passed check is only good for the exact settings it was run on: editing any field throws it away.
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const input = { host, port, username, password, fromEmail, fromName, replyTo };

  function edit<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setTicket(null);
      setError(null);
    };
  }

  function check() {
    setError(null);
    startCheck(async () => {
      const result = await checkConnectionAction(input);
      if (result.ok) {
        setTicket(result.ticket);
        toast.success("Connection works. You can save these settings now.");
      } else {
        setTicket(null);
        setError(result.error);
      }
    });
  }

  function save() {
    if (!ticket) return;
    setError(null);
    startSave(async () => {
      const result = await saveSettingsAction(input, ticket);
      if (result.ok) {
        setPassword("");
        setTicket(null);
        toast.success("Email settings saved");
        router.refresh();
      } else {
        setTicket(null);
        setError(result.error);
      }
    });
  }

  function test() {
    startTest(async () => {
      const result = await sendTestEmailAction();
      if (result.ok) toast.success(`Test email sent to ${result.sentTo}`);
      else toast.error(result.error);
    });
  }

  const busy = checking || saving || testing;
  const filled = host.trim() && username.trim() && (password || saved) && fromEmail.trim() && fromName.trim();

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {!encryptionReady && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger-line bg-danger-soft p-4 text-sm text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>Email settings are unavailable. Ask the deployment administrator to set SMTP_SETTINGS_ENCRYPTION_KEY.</p>
        </div>
      )}

      <div
        className={`flex items-start gap-3 rounded-lg border p-4 text-sm ${saved ? "border-success-line bg-success-soft" : "border-warning-line bg-warning-soft"}`}
      >
        {saved ? (
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        ) : (
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        )}
        <div className="min-w-0">
          {saved ? (
            <>
              <p className="font-semibold text-ink">
                Emails are sent from {saved.fromName} &lt;{saved.fromEmail}&gt;
              </p>
              <p className="mt-0.5 text-ink-soft">
                Mailbox {saved.username} on {saved.host}. Last verified{" "}
                {new Date(saved.verifiedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">Email isn&apos;t set up yet</p>
              <p className="mt-0.5 text-ink-soft">Until a mailbox is saved, invoices and reminders can&apos;t be emailed.</p>
            </>
          )}
        </div>
      </div>

      <Panel title="Mailbox">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Mail server" htmlFor="smtpHost" hint="Your provider's outgoing (SMTP) server, like mail.privateemail.com.">
            <Input id="smtpHost" value={host} onChange={(e) => edit(setHost)(e.target.value)} maxLength={253} autoComplete="off" />
          </FormField>
          <FormField label="Connection security" htmlFor="smtpPort" hint="Most providers use 587. Use 465 if yours says SSL/TLS.">
            <select
              id="smtpPort"
              value={port}
              onChange={(e) => edit(setPort)(Number(e.target.value))}
              className="h-8 pointer-coarse:h-10 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
            >
              <option value={587}>587, required STARTTLS</option>
              <option value={465}>465, TLS</option>
            </select>
          </FormField>
          <FormField label="Username" htmlFor="smtpUser" hint="Usually the full email address of the mailbox.">
            <Input id="smtpUser" value={username} onChange={(e) => edit(setUsername)(e.target.value)} maxLength={320} autoComplete="off" />
          </FormField>
          <FormField
            label="Password or app password"
            htmlFor="smtpPassword"
            hint={saved ? "Stored encrypted and never shown. Leave blank to keep the saved one." : "Some providers, like Gmail, need an app password."}
          >
            <div className="relative">
              <Input
                id="smtpPassword"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => edit(setPassword)(e.target.value)}
                maxLength={1024}
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground"
              >
                {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>
          </FormField>
        </div>
      </Panel>

      <Panel title="Sender">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Sender email" htmlFor="fromEmail" hint="Normally the mailbox itself. Most providers refuse any other address.">
            <Input id="fromEmail" type="email" value={fromEmail} onChange={(e) => edit(setFromEmail)(e.target.value)} maxLength={254} />
          </FormField>
          <FormField label="Sender name" htmlFor="fromName" hint="What people see as the sender in their inbox.">
            <Input id="fromName" value={fromName} onChange={(e) => edit(setFromName)(e.target.value)} maxLength={80} />
          </FormField>
          <FormField label="Reply-to address (optional)" htmlFor="replyTo" hint="Where a reply goes, such as a finance inbox. Blank means no reply address.">
            <Input id="replyTo" type="email" value={replyTo} onChange={(e) => edit(setReplyTo)(e.target.value)} maxLength={254} />
          </FormField>
        </div>
      </Panel>

      {error && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy || !filled || !encryptionReady} onClick={check}>
          {checking ? "Checking…" : "Check connection"}
        </Button>
        <Button type="button" disabled={busy || !ticket} onClick={save}>
          {saving ? "Saving…" : "Save verified settings"}
        </Button>
        <Button type="button" variant="ghost" disabled={busy || !saved} onClick={test}>
          {testing ? "Sending…" : "Send test email"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Check connection verifies the secure connection and sign-in and sends nothing. A passed check is valid for 10 minutes and only for the settings it was run on.
      </p>
    </div>
  );
}
