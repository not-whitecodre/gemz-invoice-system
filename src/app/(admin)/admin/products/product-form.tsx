"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { MoneyInput } from "@/components/inputs/money-input";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCIES, type ProductInput } from "@/lib/validation";
import { createProductAction, updateProductAction } from "./actions";

const EMPTY: ProductInput = { name: "", description: "", unitPrice: "", currency: "NGN", taxRate: "" };

export function ProductForm({ productId, initial, defaultTaxRate }: { productId?: string; initial?: Partial<ProductInput>; defaultTaxRate: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [values, setValues] = useState<ProductInput>({ ...EMPTY, ...initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = (key: keyof ProductInput) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = productId ? await updateProductAction(productId, values) : await createProductAction(values);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        return;
      }
      toast.success(productId ? "Product updated" : "Product added");
      router.push(`/admin/products/${productId ?? ("id" in result ? result.id : "")}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4" noValidate>
      <Panel title="Product">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormField label="Name" htmlFor="name" error={errors.name}>
              <Input id="name" value={values.name} onChange={(e) => set("name")(e.target.value)} maxLength={120} required autoFocus={!productId} aria-invalid={errors.name ? true : undefined} />
            </FormField>
          </div>
          <div className="sm:col-span-2">
            <FormField label="Description" htmlFor="description" error={errors.description} hint="Appears under the name on the invoice line.">
              <Textarea id="description" value={values.description} onChange={(e) => set("description")(e.target.value)} maxLength={500} rows={3} />
            </FormField>
          </div>
        </div>
      </Panel>

      <Panel title="Price and tax">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Currency" htmlFor="currency" error={errors.currency}>
            <NativeSelect id="currency" value={values.currency} onChange={(e) => set("currency")(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Unit price" htmlFor="unitPrice" error={errors.unitPrice} hint="Copied onto each invoice line, so changing it later never changes an old invoice.">
            <MoneyInput id="unitPrice" currency={values.currency} value={values.unitPrice} onValueChange={set("unitPrice")} aria-invalid={errors.unitPrice ? true : undefined} />
          </FormField>
          <FormField label="Tax rate (%)" htmlFor="taxRate" error={errors.taxRate} hint={`Leave blank to use the default rate (${defaultTaxRate}%). Enter 0 for a tax-exempt product.`}>
            <Input id="taxRate" inputMode="decimal" className="num text-right" value={values.taxRate} onChange={(e) => set("taxRate")(e.target.value.replace(/[^\d.]/g, "").slice(0, 6))} placeholder={`Default ${defaultTaxRate}`} aria-invalid={errors.taxRate ? true : undefined} />
          </FormField>
        </div>
      </Panel>

      {formError && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : productId ? "Save changes" : "Add product"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
