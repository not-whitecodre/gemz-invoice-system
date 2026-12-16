"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { billAgreementNowAction, billAllDueAction, type BillResult } from "./actions";

function useBill(run: () => Promise<BillResult>) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  function go(e?: React.MouseEvent) {
    e?.preventDefault();
    start(async () => {
      const result = await run();
      setOpen(false);
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message);
      for (const p of result.problems) toast.error(p, { duration: 10000 });
      router.refresh();
    });
  }
  return { open, setOpen, pending, go };
}

/** On an agreement: create the invoice for its next scheduled period now. */
export function BillNowButton({ id, autoSend, nextDate }: { id: string; autoSend: boolean; nextDate: string }) {
  const { open, setOpen, pending, go } = useBill(() => billAgreementNowAction(id));
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline">Create invoice now</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Create the next invoice now?</AlertDialogTitle>
          <AlertDialogDescription>
            This bills the period scheduled for {nextDate} today, and moves the schedule on.{" "}
            {autoSend ? "This agreement sends automatically, so the invoice gets its number and is emailed to the client at once." : "It is created as a draft for you to review and send."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction onClick={go} disabled={pending}>
            {pending ? "Creating…" : "Create invoice"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** On the list: bill everything whose date has come. */
export function BillAllDueButton({ count, autoSendCount }: { count: number; autoSendCount: number }) {
  const { open, setOpen, pending, go } = useBill(() => billAllDueAction());
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button>Bill {count} due</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Bill {count} due {count === 1 ? "agreement" : "agreements"}?</AlertDialogTitle>
          <AlertDialogDescription>
            An invoice is created for each period that has come due.{" "}
            {autoSendCount > 0 ? `${autoSendCount} of them ${autoSendCount === 1 ? "is" : "are"} set to send automatically and will be emailed to the client at once. The rest wait as drafts.` : "They are created as drafts for you to review and send."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction onClick={go} disabled={pending}>
            {pending ? "Billing…" : "Create invoices"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
