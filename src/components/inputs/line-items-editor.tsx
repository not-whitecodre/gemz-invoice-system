"use client";

import { useId, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import { lineAmounts, sumLines } from "@/lib/invoice-math";
import { NativeSelect } from "@/components/native-select";
import { MoneyInput } from "./money-input";

export type LineItem = { id: string; productId?: string; description: string; quantity: string; unitPrice: string; taxRate: string };

export type ProductOption = { id: string; name: string; description: string | null; unitPrice: string; currency: string; taxRate: string | null };

/** Per-line maths lives in lib/invoice-math (shared with the server, which recomputes every total itself). */
export const lineTotals = (line: LineItem) => lineAmounts(line);
export const totalsOf = (lines: LineItem[]) => sumLines(lines);

// Ids come from useId plus a per-editor counter, never a module-level counter: the server and the browser would
// disagree on it and React would report a hydration mismatch.
export const newLine = (id: string, defaults?: Partial<LineItem>): LineItem => ({
  id, description: "", quantity: "1", unitPrice: "", taxRate: "7.5", ...defaults,
});

type Props = {
  currency: string;
  initial?: LineItem[];
  onChange?: (lines: LineItem[]) => void;
  /** Active products; those in the invoice currency can be added as a line. */
  products?: ProductOption[];
  /** Tax rate (percent) given to a new line. */
  defaultTaxRate?: string;
};

/**
 * The invoice's rows. Each line is a stacked card below 768px (description on its own row, then quantity, price and
 * tax in a 2-column grid) and one grid row from 768px. Totals sit under the lines.
 */
export function LineItemsEditor({ currency, initial, onChange, products = [], defaultTaxRate = "7.5" }: Props) {
  const uid = useId();
  const next = useRef(1);
  const [lines, setLines] = useState<LineItem[]>(initial?.length ? initial : [newLine(`${uid}-0`, { taxRate: defaultTaxRate })]);

  function update(next: LineItem[]) {
    setLines(next);
    onChange?.(next);
  }
  const patch = (id: string, change: Partial<LineItem>) => update(lines.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const totals = totalsOf(lines);
  const matching = products.filter((p) => p.currency === currency);

  return (
    <div className="flex flex-col gap-3">
      <div className="hidden grid-cols-[minmax(0,1fr)_5.5rem_9rem_5.5rem_9rem_2.5rem] gap-2 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase md:grid">
        <span>Description</span>
        <span className="text-right">Qty</span>
        <span className="text-right">Unit price</span>
        <span className="text-right">Tax %</span>
        <span className="text-right">Amount</span>
        <span />
      </div>

      <ul className="flex flex-col gap-2">
        {lines.map((line, index) => {
          const { net } = lineTotals(line);
          return (
            <li
              key={line.id}
              className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-line bg-surface p-3 md:grid-cols-[minmax(0,1fr)_5.5rem_9rem_5.5rem_9rem_2.5rem] md:items-center md:gap-2 md:border-0 md:bg-transparent md:p-0"
            >
              <div className="col-span-2 md:col-span-1">
                <FormField label="Description" htmlFor={`${line.id}-d`} labelClassName="md:sr-only">
                  <Input id={`${line.id}-d`} value={line.description} onChange={(e) => patch(line.id, { description: e.target.value })} maxLength={300} />
                </FormField>
              </div>
              <FormField label="Qty" htmlFor={`${line.id}-q`} labelClassName="md:sr-only">
                <Input id={`${line.id}-q`} inputMode="decimal" className="num text-right" value={line.quantity} onChange={(e) => patch(line.id, { quantity: e.target.value.replace(/[^\d.]/g, "").slice(0, 9) })} />
              </FormField>
              <FormField label="Unit price" htmlFor={`${line.id}-p`} labelClassName="md:sr-only">
                <MoneyInput id={`${line.id}-p`} currency={currency} allowNegative value={line.unitPrice} onValueChange={(v) => patch(line.id, { unitPrice: v })} />
              </FormField>
              <FormField label="Tax %" htmlFor={`${line.id}-t`} labelClassName="md:sr-only">
                <Input id={`${line.id}-t`} inputMode="decimal" className="num text-right" value={line.taxRate} onChange={(e) => patch(line.id, { taxRate: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) })} />
              </FormField>
              <div className="col-span-2 flex items-center justify-between gap-2 border-t border-line pt-2 md:contents md:border-0 md:pt-0">
                <p className="num text-sm md:text-right">
                  <span className="mr-2 text-xs text-muted-foreground md:hidden">Amount</span>
                  <span className="font-medium">{formatMoney(net.toFixed(2), currency)}</span>
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove line ${index + 1}`}
                  disabled={lines.length === 1}
                  onClick={() => update(lines.filter((l) => l.id !== line.id))}
                  className="text-danger"
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => update([...lines, newLine(`${uid}-${next.current++}`, { taxRate: defaultTaxRate })])}>
          <Plus aria-hidden /> Add line
        </Button>
        {matching.length > 0 && (
          <NativeSelect
            aria-label="Add a line from a product"
            className="w-auto max-w-full min-w-0 flex-1 basis-48 sm:max-w-xs sm:flex-none"
            value=""
            onChange={(e) => {
              const p = matching.find((m) => m.id === e.target.value);
              if (!p) return;
              const line = newLine(`${uid}-${next.current++}`, {
                productId: p.id,
                description: p.description ? `${p.name} - ${p.description}` : p.name,
                unitPrice: p.unitPrice,
                taxRate: p.taxRate ?? defaultTaxRate,
              });
              // Replace a single empty starter line instead of leaving it behind.
              const blank = lines.length === 1 && !lines[0].description && !lines[0].unitPrice;
              update(blank ? [line] : [...lines, line]);
            }}
          >
            <option value="">Add from products…</option>
            {matching.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({formatMoney(p.unitPrice, p.currency)})
              </option>
            ))}
          </NativeSelect>
        )}
      </div>

      <dl className="num ml-auto w-full max-w-xs border-t border-line pt-3 text-sm">
        <div className="flex justify-between py-1">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd>{formatMoney(totals.subtotal.toFixed(2), currency)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="text-muted-foreground">Tax</dt>
          <dd>{formatMoney(totals.tax.toFixed(2), currency)}</dd>
        </div>
        <div className="flex justify-between border-t border-line py-2 font-heading text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatMoney(totals.total.toFixed(2), currency)}</dd>
        </div>
      </dl>
    </div>
  );
}
