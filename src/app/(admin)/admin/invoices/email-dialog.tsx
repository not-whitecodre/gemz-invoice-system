"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { emailInvoiceAction } from "./email-actions";

export type Recipient = { email: string; name: string | null; primary: boolean };

export function EmailInvoiceButton({ invoiceId, recipients, label = "Email to client" }: { invoiceId: string; recipients: Recipient[]; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(() => {
    const primary = recipients.filter((r) => r.primary).map((r) => r.email);
    return primary.length ? primary : recipients.slice(0, 1).map((r) => r.email);
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (email: string, on: boolean) => setPicked((p) => (on ? [...new Set([...p, email])] : p.filter((x) => x !== email)));

  function send() {
    setError(null);
    start(async () => {
      const result = await emailInvoiceAction(invoiceId, picked, message);
      if (!result.ok) return setError(result.error);
      if (result.failed.length) {
        setError(`${result.sent ? `Delivered to ${result.sent}, but ` : ""}${result.failed.map((f) => f.to).join(", ")} failed: ${result.failed[0].reason}`);
      } else {
        toast.success(`Invoice emailed to ${result.sent} ${result.sent === 1 ? "person" : "people"}`);
        setOpen(false);
        setMessage("");
      }
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>{label}</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email this invoice</DialogTitle>
          <DialogDescription>The PDF is attached, with a link to view it online.</DialogDescription>
        </DialogHeader>
        {recipients.length === 0 ? (
          <p className="rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning">
            This client has no email address. Add a contact on the client&apos;s page first.
          </p>
        ) : (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">Send to</legend>
            {recipients.map((r, i) => (
              <label key={r.email} htmlFor={`to-${i}`} className="flex min-h-10 items-center gap-3 rounded-sm border border-line px-3 py-2 text-sm">
                <Checkbox id={`to-${i}`} checked={picked.includes(r.email)} onCheckedChange={(c) => toggle(r.email, c === true)} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {r.name && <span className="font-medium">{r.name} </span>}
                  <span className="text-muted-foreground">{r.email}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email-message" className="text-sm font-medium">Message (optional)</label>
          <Textarea id="email-message" rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Replaces the default line above the invoice summary." />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
          <Button onClick={send} disabled={pending || picked.length === 0}>{pending ? "Sending…" : "Send email"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
