"use client";

import { useId, useState, useTransition } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changePasswordAction } from "./actions";

/** Shared by the forced first-sign-in page and My account. On success the action signs the person in again and redirects. */
export function PasswordForm({ currentLabel = "Current password" }: { currentLabel?: string }) {
  const uid = useId();
  const [pending, start] = useTransition();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = await changePasswordAction({ current, next, confirm });
      if (result && !result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {formError && (
        <p role="alert" className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <FormField label={currentLabel} htmlFor={`${uid}-current`} error={errors.current}>
        <Input id={`${uid}-current`} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} aria-invalid={errors.current ? true : undefined} />
      </FormField>
      <FormField label="New password" htmlFor={`${uid}-next`} error={errors.next} hint="At least 10 characters. A few random words is easier to remember than symbols.">
        <Input id={`${uid}-next`} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} aria-invalid={errors.next ? true : undefined} />
      </FormField>
      <FormField label="Type the new password again" htmlFor={`${uid}-confirm`} error={errors.confirm}>
        <Input id={`${uid}-confirm`} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={errors.confirm ? true : undefined} />
      </FormField>
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
