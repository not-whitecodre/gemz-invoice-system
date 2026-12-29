"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLE_LABEL } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { StaffInput } from "@/lib/validation";
import { createStaffAction } from "../actions";
import { CredentialsPanel } from "../credentials-panel";

const ROLE_HINT: Record<StaffInput["role"], string> = {
  ADMIN: "Everything, including staff accounts and settings.",
  FINANCE: "Create and change clients, invoices, payments and agreements.",
  VIEWER: "Look at everything, change nothing.",
};

export function NewStaffForm({ loginUrl }: { loginUrl: string }) {
  const uid = useId();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffInput["role"]>("FINANCE");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; tempPassword: string } | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = await createStaffAction({ name, email, role });
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        return;
      }
      setCreated({ name: name.trim(), email: email.trim().toLowerCase(), tempPassword: result.tempPassword });
    });
  }

  if (created) {
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <p role="status" className="rounded-md border border-success-line bg-success-soft px-3 py-2 text-sm text-success">
          {created.name} has been added as {ROLE_LABEL[role]}.
        </p>
        <CredentialsPanel name={created.name} email={created.email} tempPassword={created.tempPassword} loginUrl={loginUrl} />
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/staff" className={cn(buttonVariants())}>Back to staff</Link>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCreated(null);
              setName("");
              setEmail("");
            }}
          >
            Add another person
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-4" noValidate>
      {formError && (
        <p role="alert" className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{formError}</p>
      )}
      <Panel title="Person">
        <div className="flex flex-col gap-4">
          <FormField label="Name" htmlFor={`${uid}-name`} error={errors.name}>
            <Input id={`${uid}-name`} autoComplete="off" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} aria-invalid={errors.name ? true : undefined} />
          </FormField>
          <FormField label="Email" htmlFor={`${uid}-email`} error={errors.email} hint="This is what they sign in with.">
            <Input id={`${uid}-email`} type="email" autoComplete="off" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} aria-invalid={errors.email ? true : undefined} />
          </FormField>
          <FormField label="Role" htmlFor={`${uid}-role`} error={errors.role} hint={ROLE_HINT[role]}>
            <NativeSelect id={`${uid}-role`} value={role} onChange={(e) => setRole(e.target.value as StaffInput["role"])}>
              <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
              <option value="FINANCE">{ROLE_LABEL.FINANCE}</option>
              <option value="VIEWER">{ROLE_LABEL.VIEWER}</option>
            </NativeSelect>
          </FormField>
        </div>
      </Panel>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add person"}</Button>
        <Link href="/admin/staff" className={cn(buttonVariants({ variant: "ghost" }))}>Cancel</Link>
      </div>
    </form>
  );
}
