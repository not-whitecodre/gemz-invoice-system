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
import { allocateOldestFirst } from "@/lib/payment-allocation";
import { METHOD_LABEL, PAYMENT_METHODS } from "@/lib/payment-methods";
import { recordClientPaymentAction } from "./invoices/payment-actions";

type Row = { id: string; number: string; due: string; balance: string };

const dec = (v: string) => {
  try {
    return new Decimal(v || "0");
  } catch {
    return new Decimal(0);
  }
};

export function ClientPaymentForm({ clientId, currency, invoices, today, receiptTo }: { clientId: string; currency: string; invoices: Row[]; today: string; receiptTo: string | null }) {
  const router = useRouter();
  const uid = useId();
  const [pending, start] = useTransition();
  const [values, setValues] = useState({ paidAt: today, method: "BANK_TRANSFER", reference: "", note: "" });
  const [amount, setAmount] = useState("");
  const [shares, setShares] = useState<Record<string, string>>({});
  const [sendReceipt, setSendReceipt] = useState(!!receiptTo);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  const totalOwed = invoices.reduce((t, i) => t.plus(i.balance), new Decimal(0));
  const allocated = invoices.reduce((t, i) => t.plus(dec(shares[i.id] ?? "")), new Decimal(0));
  const unallocated = dec(amount).minus(allocated);

  // Typing the total re-spreads it oldest due first. Editing a single share afterwards is allowed.
  function changeAmount(v: string) {
    setAmount(v);
    setShares(allocateOldestFirst(v, invoices));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    const allocations = invoices.filter((i) => dec(shares[i.id] ?? "").gt(0)).map((i) => ({ invoiceId: i.id, amount: shares[i.id] }));
    start(async () => {
      const result = await recordClientPaymentAction(clientId, { currency, ...values, allocations }, sendReceipt && !!receiptTo);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      toast.success(`Payment recorded against ${allocations.length} invoice${allocations.length === 1 ? "" : "s"}`);
      if (result.failedReceipts > 0) toast.error(`${result.failedReceipts} receipt${result.failedReceipts === 1 ? "" : "s"} couldn't be sent. Open the invoice to see why.`);
      router.push(`/admin/clients/${clientId}`);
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
          <FormField label="Total amount received" htmlFor={`${uid}-amount`} error={errors.amount} hint={`This client owes ${formatMoney(totalOwed.toFixed(2), currency)} in ${currency}.`}>
            <MoneyInput id={`${uid}-amount`} currency={currency} value={amount} onValueChange={changeAmount} aria-invalid={errors.amount ? true : undefined} />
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
          <FormField label="Reference" htmlFor={`${uid}-reference`} error={errors.reference} hint="Optional. Shared by every invoice it pays.">
            <Input id={`${uid}-reference`} value={values.reference} maxLength={80} onChange={(e) => set("reference")(e.target.value)} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Note" htmlFor={`${uid}-note`} error={errors.note} hint="Optional. For your team only.">
              <Textarea id={`${uid}-note`} rows={2} maxLength={500} value={values.note} onChange={(e) => set("note")(e.target.value)} />
            </FormField>
          </div>
        </div>
      </Panel>

      <Panel title="Which invoices it pays" bodyClassName="p-0">
        <p className="border-b border-line px-4 py-3 text-sm text-muted-foreground">Filled in oldest due first. Change any share if the client said otherwise.</p>
        <ul className="divide-y divide-line">
          {invoices.map((i) => (
            <li key={i.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center">
              <div className="text-sm">
                <p className="font-medium text-ink">{i.number}</p>
                <p className="num text-xs text-muted-foreground">
                  Due {i.due} · balance {formatMoney(i.balance, currency)}
                </p>
              </div>
              <div>
                <label htmlFor={`${uid}-${i.id}`} className="sr-only">
                  Amount to put on {i.number}
                </label>
                <MoneyInput id={`${uid}-${i.id}`} currency={currency} value={shares[i.id] ?? ""} onValueChange={(v) => setShares((s) => ({ ...s, [i.id]: v }))} placeholder="0.00" />
              </div>
            </li>
          ))}
        </ul>
        {errors.allocations && (
          <p role="alert" className="border-t border-line px-4 py-3 text-sm text-danger">
            {errors.allocations}
          </p>
        )}
      </Panel>

      <Panel title="Receipts">
        <div className="flex items-start gap-3">
          <Checkbox id={`${uid}-receipt`} checked={sendReceipt && !!receiptTo} disabled={!receiptTo} onCheckedChange={(c) => setSendReceipt(c === true)} className="mt-0.5" />
          <label htmlFor={`${uid}-receipt`} className="text-sm">
            <span className="font-medium">Email a receipt for each invoice</span>
            <span className="block text-muted-foreground [overflow-wrap:anywhere]">
              {receiptTo ? `Goes to ${receiptTo}, one email per invoice paid, each with that invoice attached.` : "This client has no email address, so no receipt can be sent."}
            </span>
          </label>
        </div>
      </Panel>

      <FormActionBar
        summary={
          <span className={unallocated.isZero() ? "" : "text-warning"}>
            {unallocated.isZero() ? "Fully allocated" : unallocated.gt(0) ? <>Unallocated <strong className="font-heading text-base">{formatMoney(unallocated.toFixed(2), currency)}</strong></> : <>Over by <strong className="font-heading text-base">{formatMoney(unallocated.abs().toFixed(2), currency)}</strong></>}
          </span>
        }
      >
        <Button type="submit" disabled={pending || !unallocated.isZero() || allocated.lte(0)}>
          {pending ? "Saving…" : "Record payment"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>
          Cancel
        </Button>
      </FormActionBar>
    </form>
  );
}
