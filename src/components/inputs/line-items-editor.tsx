"use client";

import { useId, useRef, useState } from "react";
import Decimal from "decimal.js";
import { Plus, Trash2 } from "lucide-react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import { MoneyInput } from "./money-input";

export type LineItem = { id: string; description: string; quantity: string; unitPrice: string; taxRate: string };

const num = (v: string) => {
  try {
    return v === "" || v === "." ? new Decimal(0) : new Decimal(v);
  } catch {
    return new Decimal(0);
  }
};

/** Per-line maths in decimal.js: tax is worked out on each line, then summed, so lines with different rates stay exact. */
export function lineTotals(line: LineItem) {
  const net = num(line.quantity).times(num(line.unitPrice)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const tax = net.times(num(line.taxRate)).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return { net, tax, gross: net.plus(tax) };
}

export function totalsOf(lines: LineItem[]) {
  return lines.reduce(
    (t, l) => {
      const { net, tax } = lineTotals(l);
      return { subtotal: t.subtotal.plus(net), tax: t.tax.plus(tax), total: t.total.plus(net).plus(tax) };
    },
    { subtotal: new Decimal(0), tax: new Decimal(0), total: new Decimal(0) },
  );
}

// Ids come from useId plus a per-editor counter, never a module-level counter: the server and the browser would
// disagree on it and React would report a hydration mismatch.
export const newLine = (id: string, defaults?: Partial<LineItem>): LineItem => ({
  id, description: "", quantity: "1", unitPrice: "", taxRate: "7.5", ...defaults,
});

type Props = { currency: string; initial?: LineItem[]; onChange?: (lines: LineItem[]) => void };

/**
 * The invoice's rows. Each line is a stacked card below 768px (description on its own row, then quantity, price and
 * tax in a 2-column grid) and one grid row from 768px. Totals sit under the lines.
 */
export function LineItemsEditor({ currency, initial, onChange }: Props) {
  const uid = useId();
  const next = useRef(1);
  const [lines, setLines] = useState<LineItem[]>(initial?.length ? initial : [newLine(`${uid}-0`)]);

  function update(next: LineItem[]) {
    setLines(next);
    onChange?.(next);
  }
  const patch = (id: string, change: Partial<LineItem>) => update(lines.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const totals = totalsOf(lines);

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
                <MoneyInput id={`${line.id}-p`} currency={currency} value={line.unitPrice} onValueChange={(v) => patch(line.id, { unitPrice: v })} />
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

      <div>
        <Button type="button" variant="outline" size="sm" onClick={() => update([...lines, newLine(`${uid}-${next.current++}`)])}>
          <Plus aria-hidden /> Add line
        </Button>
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
