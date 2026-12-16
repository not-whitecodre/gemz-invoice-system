"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { setAgreementStatusAction } from "./actions";

export function AgreementStatusButtons({ id, status, title }: { id: string; status: "ACTIVE" | "PAUSED" | "ENDED"; title: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function run(action: "pause" | "resume" | "end") {
    start(async () => {
      const result = await setAgreementStatusAction(id, action);
      if (result.ok) {
        toast.success({ pause: "Agreement paused", resume: "Agreement resumed", end: "Agreement ended" }[action]);
        setOpen(false);
      } else {
        setOpen(false);
        toast.error(result.error);
      }
    });
  }

  if (status === "ENDED") return null;
  return (
    <>
      {status === "ACTIVE" ? (
        <Button variant="outline" disabled={pending} onClick={() => run("pause")}>
          Pause
        </Button>
      ) : (
        <Button variant="outline" disabled={pending} onClick={() => run("resume")}>
          Resume
        </Button>
      )}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger render={<Button variant="outline" className="text-danger">End</Button>} />
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End “{title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              No more invoices will be raised from it. Invoices already raised and their history are kept. An ended agreement can&apos;t be restarted; create a new one instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => run("end")} disabled={pending} variant="destructive">
              {pending ? "Ending…" : "End agreement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
