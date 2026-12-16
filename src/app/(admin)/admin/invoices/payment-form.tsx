"use client";

import Decimal from "decimal.js";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormActionBar } from "@/components/form-action-bar";
import { FormField } from "@/components/form-field";
import { DateField } from "@/components/inputs/date-field";
import { MoneyInput } from "@/components/inputs/money-input";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import { METHOD_LABEL, PAYMENT_METHODS } from "@/lib/payment-methods";
import { recordPaymentAction } from "./payment-actions";

export function PaymentForm({ invoiceId, currency, balance, today, receiptTo }: { invoiceId: string; currency: string; balance: string; today: string; receiptTo: string | null }) {
  const router = useRouter();
  const uid = useId();
  const [pending, start] = useTransition();
  const [values, setValues] = useState({ amount: balance, paidAt: today, method: "BANK_TRANSFER", reference: "", note: "" });
  const [sendReceipt, setSendReceipt] = useState(!!receiptTo);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  let remaining: string | null = null;
  try {
    remaining = values.amount ? new Decimal(balance).minus(values.amount || "0").toFixed(2) : null;
  } catch {
    remaining = null;
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = await recordPaymentAction(invoiceId, values, sendReceipt && !!receiptTo);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      toast.success("Payment recorded");
      if (result.receipt === "sent") toast.success("Receipt emailed");
      if (result.receipt === "failed") toast.error(`Payment saved, but the receipt wasn't sent. ${result.receiptError ?? ""}`);
      router.push(`/admin/invoices/${invoiceId}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {formError && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <Panel title="Payment details">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Amount received" htmlFor={`${uid}-amount`} error={errors.amount} hint={`Up to the balance due, ${formatMoney(balance, currency)}.`}>
            <MoneyInput id={`${uid}-amount`} currency={currency} value={values.amount} onValueChange={set("amount")} aria-invalid={errors.amount ? true : undefined} />
          </FormField>
          <FormField label="Date paid" htmlFor={`${uid}-paidAt`} error={errors.paidAt}>
            <DateField id={`${uid}-paidAt`} value={values.paidAt} max={today} onChange={(e) => set("paidAt")(e.target.value)} aria-invalid={errors.paidAt ? true : undefined} />
          </FormField>
          <FormField label="Method" htmlFor={`${uid}-method`} error={errors.method}>
            <NativeSelect id={`${uid}-method`} value={values.method} onChange={(e) => set("method")(e.target.value)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Reference" htmlFor={`${uid}-reference`} error={errors.reference} hint="Optional. A transfer reference or cheque number.">
            <Input id={`${uid}-reference`} value={values.reference} maxLength={80} onChange={(e) => set("reference")(e.target.value)} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Note" htmlFor={`${uid}-note`} error={errors.note} hint="Optional. For your team only; the client doesn't see it.">
              <Textarea id={`${uid}-note`} rows={2} maxLength={500} value={values.note} onChange={(e) => set("note")(e.target.value)} />
            </FormField>
          </div>
        </div>
      </Panel>

      <Panel title="Receipt">
        <div className="flex items-start gap-3">
          <Checkbox id={`${uid}-receipt`} checked={sendReceipt && !!receiptTo} disabled={!receiptTo} onCheckedChange={(c) => setSendReceipt(c === true)} className="mt-0.5" />
          <label htmlFor={`${uid}-receipt`} className="text-sm">
            <span className="font-medium">Email a receipt to the client</span>
            <span className="block text-muted-foreground [overflow-wrap:anywhere]">
              {receiptTo ? `Goes to ${receiptTo}, with the updated invoice attached.` : "This client has no email address, so no receipt can be sent."}
            </span>
          </label>
        </div>
      </Panel>

      <FormActionBar summary={remaining !== null && <span>Balance after <strong className="font-heading text-base">{formatMoney(remaining, currency)}</strong></span>}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Record payment"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>
          Cancel
        </Button>
      </FormActionBar>
    </form>
  );
}
