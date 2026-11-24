"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { setClientArchivedAction } from "./actions";

export function ArchiveButton({ clientId, name, archived }: { clientId: string; name: string; archived: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function run() {
    start(async () => {
      const result = await setClientArchivedAction(clientId, !archived);
      if (result.ok) {
        toast.success(archived ? "Client restored" : "Client archived");
        setOpen(false);
      } else toast.error(result.error);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline">{archived ? "Restore" : "Archive"}</Button>} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{archived ? `Restore ${name}?` : `Archive ${name}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {archived
              ? "The client will appear in the main list again and can be billed."
              : "The client is hidden from the main list and can't get new invoices. Existing invoices and history are kept, and you can restore the client any time."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={run} disabled={pending}>
            {pending ? "Working…" : archived ? "Restore client" : "Archive client"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
