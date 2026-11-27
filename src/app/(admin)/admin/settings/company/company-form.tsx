"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CompanyInput } from "@/lib/validation";
import { saveCompanyAction } from "./actions";

export function CompanyForm({ initial }: { initial: CompanyInput }) {
  const [pending, start] = useTransition();
  const [values, setValues] = useState<CompanyInput>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const text = (key: keyof CompanyInput, label: string, extra?: { hint?: string; max?: number; inputMode?: "decimal" | "numeric" | "email" | "tel" }) => (
    <FormField label={label} htmlFor={key} error={errors[key]} hint={extra?.hint}>
      <Input id={key} value={values[key]} inputMode={extra?.inputMode} maxLength={extra?.max ?? 200} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} aria-invalid={errors[key] ? true : undefined} />
    </FormField>
  );
  const area = (key: keyof CompanyInput, label: string, hint?: string, rows = 4) => (
    <FormField label={label} htmlFor={key} error={errors[key]} hint={hint}>
      <Textarea id={key} rows={rows} value={values[key]} maxLength={1000} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} aria-invalid={errors[key] ? true : undefined} />
    </FormField>
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = await saveCompanyAction(values);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        return;
      }
      toast.success("Company details saved");
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4" noValidate>
      <Panel title="Company">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("legalName", "Legal name", { max: 160 })}
          {text("tradingName", "Trading name", { max: 160 })}
          <div className="sm:col-span-2">{text("addressLine", "Address")}</div>
          {text("city", "City", { max: 80 })}
          {text("country", "Country", { max: 80 })}
          {text("tin", "Tax identification number (TIN)", { max: 30, hint: "Printed on the invoice and kept for e-invoicing." })}
          {text("rcNumber", "RC number", { max: 30 })}
          {text("email", "Email", { inputMode: "email", max: 254 })}
          {text("phone", "Phone", { inputMode: "tel", max: 40 })}
          <div className="sm:col-span-2">{text("website", "Website")}</div>
        </div>
      </Panel>

      <Panel title="Where clients pay">
        <div className="grid gap-4 sm:grid-cols-2">
          {area("bankDetailsNgn", "Naira (NGN) account", "Printed under the totals of a naira invoice. Bank, account name, account number.")}
          {area("bankDetailsUsd", "Dollar (USD) account", "Printed under the totals of a dollar invoice. Include the SWIFT code if needed.")}
        </div>
      </Panel>

      <Panel title="Invoice defaults">
        <div className="grid gap-4 sm:grid-cols-3">
          {text("invoicePrefix", "Number prefix", { max: 8, hint: "Numbers look like INV-2026-0001." })}
          {text("defaultTaxRate", "VAT rate (%)", { inputMode: "decimal", max: 6, hint: "Used when a product has no rate of its own." })}
          {text("defaultDueDays", "Days until due", { inputMode: "numeric", max: 3 })}
          <div className="sm:col-span-3">{area("footerNote", "Footer note", "Printed at the bottom of every invoice.", 2)}</div>
        </div>
      </Panel>

      {formError && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save details"}
        </Button>
      </div>
    </form>
  );
}
