"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL } from "@/lib/roles";
import type { StaffInput } from "@/lib/validation";
import { resetStaffPasswordAction, setStaffActiveAction, updateStaffRoleAction } from "../actions";
import { CredentialsPanel } from "../credentials-panel";

type Role = StaffInput["role"];

export function StaffControls({ id, name, email, role, active, loginUrl }: { id: string; name: string; email: string; role: Role; active: boolean; loginUrl: string }) {
  const uid = useId();
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useState<Role>(role);
  const [resetOpen, setResetOpen] = useState(false);
  const [activeOpen, setActiveOpen] = useState(false);
  const [temp, setTemp] = useState<string | null>(null);

  function saveRole() {
    start(async () => {
      const result = await updateStaffRoleAction(id, chosen);
      if (result.ok) toast.success(`${name} is now ${ROLE_LABEL[chosen]}`);
      else {
        toast.error(result.error);
        setChosen(role);
      }
    });
  }

  function toggleActive() {
    start(async () => {
      const result = await setStaffActiveAction(id, !active);
      if (result.ok) {
        toast.success(active ? `${name} can no longer sign in` : `${name} can sign in again`);
        setActiveOpen(false);
      } else toast.error(result.error);
    });
  }

  function reset() {
    start(async () => {
      const result = await resetStaffPasswordAction(id);
      setResetOpen(false);
      if (result.ok) setTemp(result.tempPassword);
      else toast.error(result.error);
    });
  }

  return (
    <>
      <Panel title="Role">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <FormField label="Role" htmlFor={`${uid}-role`}>
              <NativeSelect id={`${uid}-role`} value={chosen} onChange={(e) => setChosen(e.target.value as Role)}>
                <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
                <option value="FINANCE">{ROLE_LABEL.FINANCE}</option>
                <option value="VIEWER">{ROLE_LABEL.VIEWER}</option>
              </NativeSelect>
            </FormField>
          </div>
          <Button type="button" disabled={pending || chosen === role} onClick={saveRole}>
            {pending ? "Saving…" : "Save role"}
          </Button>
        </div>
      </Panel>

      <Panel title="Access">
        <div className="flex flex-wrap gap-2">
          <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
            <AlertDialogTrigger render={<Button variant="outline" disabled={!active}>Reset password</Button>} />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset the password for {name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  They are signed out everywhere at once. You will be shown a new temporary password once, and they must choose their own when they sign in.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={reset} disabled={pending}>{pending ? "Working…" : "Reset password"}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog open={activeOpen} onOpenChange={setActiveOpen}>
            <AlertDialogTrigger render={<Button variant="outline" className={active ? "text-danger" : undefined}>{active ? "Deactivate" : "Reactivate"}</Button>} />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{active ? `Deactivate ${name}?` : `Reactivate ${name}?`}</AlertDialogTitle>
                <AlertDialogDescription>
                  {active
                    ? "They are signed out at once and can't sign in again. Everything they created stays exactly as it is, and you can reactivate them any time."
                    : "They can sign in again with their current password."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={toggleActive} disabled={pending}>{pending ? "Working…" : active ? "Deactivate" : "Reactivate"}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        {!active && <p className="mt-3 text-sm text-muted-foreground">This account is inactive. Reactivate it before resetting its password.</p>}
      </Panel>

      {temp && <CredentialsPanel title="New temporary password" name={name} email={email} tempPassword={temp} loginUrl={loginUrl} />}
    </>
  );
}
