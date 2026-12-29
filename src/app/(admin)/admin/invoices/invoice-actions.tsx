"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteDraftAction, issueInvoiceAction, voidInvoiceAction } from "./actions";
import { rotatePublicLinkAction } from "./link-actions";
import { reversePaymentAction } from "./payment-actions";
import { sendReminderAction } from "./reminder-actions";

/** Send (a draft). Numbers and locks the invoice, so it asks first. */
export function IssueButton({ invoiceId, clientName, total }: { invoiceId: string; clientName: string; total: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function run() {
    start(async () => {
      const result = await issueInvoiceAction(invoiceId);
      if (result.ok) {
        toast.success(`Invoice ${result.number} sent`);
        setOpen(false);
        router.refresh();
      } else {
        setOpen(false);
        toast.error(result.error);
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button>Send invoice</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Send this invoice?</AlertDialogTitle>
          <AlertDialogDescription>
            {clientName}, {total}. It gets its invoice number now and is locked: it can no longer be edited, only voided.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending}>
            {pending ? "Sending…" : "Send invoice"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeleteDraftButton({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function run() {
    start(async () => {
      const result = await deleteDraftAction(invoiceId);
      if (result.ok) {
        toast.success("Draft deleted");
        router.push("/admin/invoices");
        router.refresh();
      } else {
        setOpen(false);
        toast.error(result.error);
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" className="text-danger">Delete draft</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
          <AlertDialogDescription>
            It has no invoice number yet, so nothing is lost from your records. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending} variant="destructive">
            {pending ? "Deleting…" : "Delete draft"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function VoidButton({ invoiceId, number }: { invoiceId: string; number: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(e: React.MouseEvent) {
    e.preventDefault(); // keep the dialog open until the server answers
    setError(null);
    start(async () => {
      const result = await voidInvoiceAction(invoiceId, reason);
      if (result.ok) {
        toast.success(`Invoice ${number} voided`);
        setOpen(false);
        setReason("");
        router.refresh();
      } else setError((!result.ok && result.fields?.reason) || result.error);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <AlertDialogTrigger render={<Button variant="outline" className="text-danger">Void</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Void invoice {number}?</AlertDialogTitle>
          <AlertDialogDescription>
            The invoice stays on record, marked void, and its number is not reused. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="void-reason" className="text-sm font-medium">Reason</label>
          <Textarea id="void-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: wrong amount, raised against the wrong client" aria-invalid={error ? true : undefined} />
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep invoice</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending} variant="destructive">
            {pending ? "Voiding…" : "Void invoice"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ReversePaymentButton({ paymentId, amount }: { paymentId: string; amount: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(e: React.MouseEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const result = await reversePaymentAction(paymentId, reason);
      if (result.ok) {
        toast.success("Payment reversed");
        setOpen(false);
        setReason("");
        router.refresh();
      } else setError(result.error);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <AlertDialogTrigger render={<Button variant="outline" size="sm" className="text-danger">Reverse</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reverse this payment of {amount}?</AlertDialogTitle>
          <AlertDialogDescription>
            It stays on record, struck through, and the balance due goes back up. Payments are never edited: record the correct one afterwards.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`reverse-${paymentId}`} className="text-sm font-medium">Reason</label>
          <Textarea id={`reverse-${paymentId}`} rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: recorded against the wrong invoice, transfer bounced" aria-invalid={error ? true : undefined} />
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep payment</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending} variant="destructive">
            {pending ? "Reversing…" : "Reverse payment"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Send a payment reminder right now, to the client's primary contact. */
export function SendReminderButton({ invoiceId, number, recipient }: { invoiceId: string; number: string; recipient: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function run(e: React.MouseEvent) {
    e.preventDefault();
    start(async () => {
      const result = await sendReminderAction(invoiceId);
      setOpen(false);
      if (result.ok) toast.success(`Reminder sent to ${result.to}`);
      else toast.error(result.error);
      router.refresh();
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" disabled={!recipient}>Send reminder</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Send a reminder for {number}?</AlertDialogTitle>
          <AlertDialogDescription>
            {recipient ? `It goes to ${recipient} now, with the invoice attached, using the wording in Settings > Payment reminders.` : "This client has no email address."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending || !recipient}>
            {pending ? "Sending…" : "Send reminder"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Replaces the public /i/ link. The old one stops working at once, so it asks first. */
export function RotateLinkButton({ invoiceId, number }: { invoiceId: string; number: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function run(e: React.MouseEvent) {
    e.preventDefault();
    start(async () => {
      const result = await rotatePublicLinkAction(invoiceId);
      setOpen(false);
      if (result.ok) {
        // Offered straight away, so the person can copy it without hunting for the Copy link button.
        try {
          await navigator.clipboard.writeText(result.url);
          toast.success("Link replaced and the new one is copied");
        } catch {
          toast.message("Link replaced. Copy the new one", { description: result.url, duration: 12000 });
        }
        router.refresh();
      } else toast.error(result.error);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline"><RefreshCw aria-hidden /> Replace link</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Replace the link for invoice {number}?</AlertDialogTitle>
          <AlertDialogDescription>
            Use this if the link went to the wrong person. The old link stops working at once for everyone, including the client&apos;s earlier emails. Emails and reminders you send from now on carry the new link.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep current link</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending}>{pending ? "Replacing…" : "Replace link"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
