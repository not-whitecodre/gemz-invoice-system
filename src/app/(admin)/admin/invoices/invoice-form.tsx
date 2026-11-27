"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormActionBar } from "@/components/form-action-bar";
import { FormField } from "@/components/form-field";
import { DateField } from "@/components/inputs/date-field";
import { LineItemsEditor, totalsOf, type LineItem, type ProductOption } from "@/components/inputs/line-items-editor";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addDays } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { CURRENCIES, type InvoiceInput } from "@/lib/validation";
import { createInvoiceAction, updateInvoiceAction } from "./actions";

export type ClientOption = { id: string; name: string; currency: string };

type Props = {
  invoiceId?: string;
  clients: ClientOption[];
  products: ProductOption[];
  defaultTaxRate: string;
  defaultDueDays: number;
  /** Today in Lagos, "YYYY-MM-DD". */
  today: string;
  initial?: InvoiceInput;
  /** Client chosen on the way in (from a client's page). */
  presetClientId?: string;
};

export function InvoiceForm({ invoiceId, clients, products, defaultTaxRate, defaultDueDays, today, initial, presetClientId }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const preset = clients.find((c) => c.id === presetClientId);
  const [values, setValues] = useState<Omit<InvoiceInput, "lines">>(
    initial ?? {
      clientId: preset?.id ?? "",
      currency: preset?.currency ?? "NGN",
      issueDate: today,
      dueDate: addDays(today, defaultDueDays),
      exchangeRate: "",
      externalReference: "",
      notes: "",
      terms: "",
      lines: [],
    },
  );
  const [lines, setLines] = useState<LineItem[]>(
    initial?.lines.map((l, i) => ({ id: `saved-${i}`, ...l })) ?? [],
  );
  const [dueTouched, setDueTouched] = useState(!!initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = (key: keyof Omit<InvoiceInput, "lines">) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  const total = totalsOf(lines).total.toFixed(2);

  function pickClient(id: string) {
    const c = clients.find((x) => x.id === id);
    setValues((v) => ({ ...v, clientId: id, currency: c?.currency ?? v.currency }));
  }
  function pickIssueDate(value: string) {
    setValues((v) => ({ ...v, issueDate: value, dueDate: !dueTouched && value ? addDays(value, defaultDueDays) : v.dueDate }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    const payload: InvoiceInput = { ...values, lines: lines.map((l) => ({ productId: l.productId, description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, taxRate: l.taxRate })) };
    start(async () => {
      const result = invoiceId ? await updateInvoiceAction(invoiceId, payload) : await createInvoiceAction(payload);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      toast.success(invoiceId ? "Draft saved" : "Draft created");
      router.push(`/admin/invoices/${invoiceId ?? ("id" in result ? result.id : "")}`);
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

      <Panel title="Invoice details">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <FormField label="Client" htmlFor="clientId" error={errors.clientId}>
              <NativeSelect id="clientId" value={values.clientId} onChange={(e) => pickClient(e.target.value)} aria-invalid={errors.clientId ? true : undefined}>
                <option value="">Choose a client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField label="Currency" htmlFor="currency" error={errors.currency}>
            <NativeSelect id="currency" value={values.currency} onChange={(e) => set("currency")(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {values.currency !== "NGN" ? (
            <FormField label={`Exchange rate (₦ per 1 ${values.currency})`} htmlFor="exchangeRate" error={errors.exchangeRate} hint="Fixed on the invoice. Needed before it can be sent.">
              <Input id="exchangeRate" inputMode="decimal" className="num text-right" value={values.exchangeRate} onChange={(e) => set("exchangeRate")(e.target.value.replace(/[^\d.]/g, "").slice(0, 19))} aria-invalid={errors.exchangeRate ? true : undefined} />
            </FormField>
          ) : (
            <div className="hidden lg:block" />
          )}
          <FormField label="Issue date" htmlFor="issueDate" error={errors.issueDate}>
            <DateField id="issueDate" value={values.issueDate} onChange={(e) => pickIssueDate(e.target.value)} aria-invalid={errors.issueDate ? true : undefined} />
          </FormField>
          <FormField label="Due date" htmlFor="dueDate" error={errors.dueDate}>
            <DateField id="dueDate" value={values.dueDate} min={values.issueDate} onChange={(e) => { setDueTouched(true); set("dueDate")(e.target.value); }} aria-invalid={errors.dueDate ? true : undefined} />
          </FormField>
          <FormField label="Your reference" htmlFor="externalReference" error={errors.externalReference} hint="Optional. A PO number or the e-invoicing portal's number.">
            <Input id="externalReference" value={values.externalReference} maxLength={80} onChange={(e) => set("externalReference")(e.target.value)} />
          </FormField>
        </div>
      </Panel>

      <Panel title="Items">
        <LineItemsEditor currency={values.currency} initial={lines.length ? lines : undefined} onChange={setLines} products={products} defaultTaxRate={defaultTaxRate} />
        {errors.lines && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {errors.lines}
          </p>
        )}
      </Panel>

      <Panel title="Notes and terms">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Notes" htmlFor="notes" error={errors.notes} hint="Shown to the client under the items.">
            <Textarea id="notes" rows={3} maxLength={2000} value={values.notes} onChange={(e) => set("notes")(e.target.value)} />
          </FormField>
          <FormField label="Terms" htmlFor="terms" error={errors.terms} hint="For example payment terms or late-payment charges.">
            <Textarea id="terms" rows={3} maxLength={2000} value={values.terms} onChange={(e) => set("terms")(e.target.value)} />
          </FormField>
        </div>
      </Panel>

      <FormActionBar summary={<span>Total <strong className="font-heading text-base">{formatMoney(total, values.currency)}</strong></span>}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : invoiceId ? "Save draft" : "Save as draft"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>
          Cancel
        </Button>
      </FormActionBar>
    </form>
  );
}
