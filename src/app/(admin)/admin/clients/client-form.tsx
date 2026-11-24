"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCIES, type ClientInput } from "@/lib/validation";
import { createClientAction, updateClientAction } from "./actions";

const EMPTY: Record<keyof ClientInput, string> = {
  name: "", legalName: "", tin: "", email: "", phone: "", addressLine: "", city: "", state: "", country: "Nigeria", currency: "NGN", notes: "",
};

export function ClientForm({ clientId, initial }: { clientId?: string; initial?: Partial<Record<keyof ClientInput, string | null>> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [values, setValues] = useState<Record<keyof ClientInput, string>>({ ...EMPTY, ...Object.fromEntries(Object.entries(initial ?? {}).map(([k, v]) => [k, v ?? ""])) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = (key: keyof ClientInput) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = clientId ? await updateClientAction(clientId, values) : await createClientAction(values);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        return;
      }
      toast.success(clientId ? "Client updated" : "Client added");
      router.push(`/admin/clients/${clientId ?? ("id" in result ? result.id : "")}`);
      router.refresh();
    });
  }

  const field = (key: keyof ClientInput, label: string, props: React.ComponentProps<typeof Input> = {}, hint?: string) => (
    <FormField label={label} htmlFor={key} error={errors[key]} hint={hint}>
      <Input id={key} name={key} value={values[key]} onChange={set(key)} aria-invalid={errors[key] ? true : undefined} {...props} />
    </FormField>
  );

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4" noValidate>
      <Panel title="Client">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("name", "Name", { required: true, maxLength: 120, autoFocus: !clientId })}
          {field("legalName", "Legal name", { maxLength: 160 }, "As it should appear on invoices, if different.")}
          {field("tin", "Tax identification number (TIN)", { maxLength: 30 }, "Kept for e-invoicing. Optional.")}
          <FormField label="Default currency" htmlFor="currency" error={errors.currency} hint="New invoices for this client start in this currency.">
            <NativeSelect id="currency" name="currency" value={values.currency} onChange={set("currency")}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
      </Panel>

      <Panel title="Contact and address">
        <div className="grid gap-4 sm:grid-cols-2">
          {field("email", "General email", { type: "email", maxLength: 254 }, "People who receive invoices are added as contacts after saving.")}
          {field("phone", "Phone", { type: "tel", maxLength: 40 })}
          <div className="sm:col-span-2">{field("addressLine", "Address", { maxLength: 200 })}</div>
          {field("city", "City", { maxLength: 80 })}
          {field("state", "State", { maxLength: 80 })}
          {field("country", "Country", { maxLength: 80 })}
        </div>
      </Panel>

      <Panel title="Notes">
        <FormField label="Internal notes" htmlFor="notes" error={errors.notes} hint="Only staff see these.">
          <Textarea id="notes" name="notes" value={values.notes} onChange={set("notes")} maxLength={2000} rows={4} />
        </FormField>
      </Panel>

      {formError && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : clientId ? "Save changes" : "Add client"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
