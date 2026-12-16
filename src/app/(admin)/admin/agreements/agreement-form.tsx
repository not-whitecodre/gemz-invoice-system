"use client";

import Decimal from "decimal.js";
import { useId, useRef, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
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
import { CYCLES, CYCLE_LABEL, discountAmount, netAmount, resolveMilestones, type DiscountKind } from "@/lib/agreements";
import { formatMoney } from "@/lib/format";
import { CURRENCIES, type AgreementInput } from "@/lib/validation";
import { createAgreementAction, updateAgreementAction } from "./actions";

export type ClientOption = { id: string; name: string; currency: string };
export type ProductOption = { id: string; name: string; unitPrice: string; currency: string };
type Stage = { key: string; label: string; kind: "PERCENT" | "FIXED"; value: string; billingDate: string };

type Props = {
  agreementId?: string;
  clients: ClientOption[];
  products: ProductOption[];
  today: string;
  initial?: AgreementInput;
  presetClientId?: string;
  /** Invoices exist: product, cycle and start date can't change. */
  identityLocked?: boolean;
  /** A stage has been billed: the stages can't change. */
  stagesLocked?: boolean;
};

export function AgreementForm({ agreementId, clients, products, today, initial, presetClientId, identityLocked, stagesLocked }: Props) {
  const router = useRouter();
  const uid = useId();
  const counter = useRef(1);
  const [pending, start] = useTransition();
  const preset = clients.find((c) => c.id === presetClientId);
  const [v, setV] = useState<Omit<AgreementInput, "milestones">>(
    initial ?? { clientId: preset?.id ?? "", productId: "", title: "", amount: "", currency: preset?.currency ?? "NGN", cycle: "MONTHLY", startDate: today, endDate: "", discountType: "NONE", discountValue: "", autoSend: false, notes: "" },
  );
  const [stages, setStages] = useState<Stage[]>(initial?.milestones.map((m, i) => ({ key: `saved-${i}`, label: m.label, kind: m.kind as Stage["kind"], value: m.value, billingDate: m.billingDate })) ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(key: K) => (value: (typeof v)[K]) => setV((x) => ({ ...x, [key]: value }));

  const oneOff = v.cycle === "ONE_OFF";
  const net = netAmount(v.amount, v.discountType as DiscountKind, v.discountValue);
  const discount = discountAmount(v.amount, v.discountType as DiscountKind, v.discountValue);
  const resolved = stages.length ? resolveMilestones(net, stages.map((s) => ({ kind: s.kind, value: s.value }))) : null;
  const stageTotal = resolved ? (resolved.ok ? net : resolved.total) : new Decimal(0);

  function pickProduct(id: string) {
    const p = products.find((x) => x.id === id);
    setV((x) => ({
      ...x,
      productId: id,
      title: x.title || (p ? p.name : ""),
      // Start from the product's list price; the agreed price is whatever you then type.
      amount: p && !x.amount ? p.unitPrice : x.amount,
      currency: p && !x.amount ? p.currency : x.currency,
    }));
  }
  function pickClient(id: string) {
    const c = clients.find((x) => x.id === id);
    setV((x) => ({ ...x, clientId: id, currency: c && !x.amount ? c.currency : x.currency }));
  }
  const patchStage = (key: string, change: Partial<Stage>) => setStages((s) => s.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const newStage = (label = ""): Stage => ({ key: `${uid}-${counter.current++}`, label, kind: "PERCENT", value: "", billingDate: v.startDate || today });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    const payload: AgreementInput = { ...v, milestones: oneOff ? stages.map((s) => ({ label: s.label, kind: s.kind, value: s.value, billingDate: s.billingDate })) : [] };
    start(async () => {
      const result = agreementId ? await updateAgreementAction(agreementId, payload) : await createAgreementAction(payload);
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      toast.success(agreementId ? "Agreement saved" : "Agreement created");
      router.push(`/admin/agreements/${agreementId ?? ("id" in result ? result.id : "")}`);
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
      {identityLocked && (
        <p role="status" className="rounded-lg border border-info-line bg-info-soft px-3 py-2 text-sm text-info">
          Invoices have been raised from this agreement, so the product, cycle and start date are locked. Price, discount, end date and notes can change; they apply to invoices from now on.
        </p>
      )}

      <Panel title="Who and what">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Client" htmlFor={`${uid}-client`} error={errors.clientId}>
            <NativeSelect id={`${uid}-client`} value={v.clientId} disabled={!!agreementId} onChange={(e) => pickClient(e.target.value)} aria-invalid={errors.clientId ? true : undefined}>
              <option value="">Choose a client…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Product" htmlFor={`${uid}-product`} error={errors.productId}>
            <NativeSelect id={`${uid}-product`} value={v.productId} disabled={identityLocked} onChange={(e) => pickProduct(e.target.value)} aria-invalid={errors.productId ? true : undefined}>
              <option value="">Choose a product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Title" htmlFor={`${uid}-title`} error={errors.title} hint="Printed on each invoice line, followed by the period. For example: Hosting and maintenance.">
              <Input id={`${uid}-title`} value={v.title} maxLength={160} onChange={(e) => set("title")(e.target.value)} aria-invalid={errors.title ? true : undefined} />
            </FormField>
          </div>
        </div>
      </Panel>

      <Panel title="Price and schedule">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Billed" htmlFor={`${uid}-cycle`} error={errors.cycle}>
            <NativeSelect id={`${uid}-cycle`} value={v.cycle} disabled={identityLocked} onChange={(e) => { set("cycle")(e.target.value); if (e.target.value !== "ONE_OFF") setStages([]); }}>
              {CYCLES.map((c) => (
                <option key={c} value={c}>
                  {CYCLE_LABEL[c]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label={oneOff ? "Agreed amount" : "Amount per invoice"} htmlFor={`${uid}-amount`} error={errors.amount} hint="Before discount and tax.">
            <MoneyInput id={`${uid}-amount`} currency={v.currency} value={v.amount} onValueChange={set("amount")} aria-invalid={errors.amount ? true : undefined} />
          </FormField>
          <FormField label="Currency" htmlFor={`${uid}-currency`} error={errors.currency}>
            <NativeSelect id={`${uid}-currency`} value={v.currency} onChange={(e) => set("currency")(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label={oneOff ? "First (or only) bill date" : "Starts"} htmlFor={`${uid}-start`} error={errors.startDate} hint={oneOff ? undefined : "The first invoice is raised on this date, then on the same day each period."}>
            <DateField id={`${uid}-start`} value={v.startDate} disabled={identityLocked} onChange={(e) => set("startDate")(e.target.value)} aria-invalid={errors.startDate ? true : undefined} />
          </FormField>
          <FormField label="Ends" htmlFor={`${uid}-end`} error={errors.endDate} hint="Optional. No invoices are raised after this date.">
            <DateField id={`${uid}-end`} value={v.endDate} min={v.startDate} onChange={(e) => set("endDate")(e.target.value)} aria-invalid={errors.endDate ? true : undefined} />
          </FormField>
        </div>
      </Panel>

      <Panel title="Discount">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Discount" htmlFor={`${uid}-dtype`}>
            <NativeSelect id={`${uid}-dtype`} value={v.discountType} onChange={(e) => setV((x) => ({ ...x, discountType: e.target.value, discountValue: "" }))}>
              <option value="NONE">No discount</option>
              <option value="PERCENT">Percentage</option>
              <option value="FIXED">Fixed amount</option>
            </NativeSelect>
          </FormField>
          {v.discountType === "PERCENT" && (
            <FormField label="Percent off" htmlFor={`${uid}-dval`} error={errors.discountValue}>
              <Input id={`${uid}-dval`} inputMode="decimal" className="num text-right" value={v.discountValue} onChange={(e) => set("discountValue")(e.target.value.replace(/[^\d.]/g, "").slice(0, 6))} aria-invalid={errors.discountValue ? true : undefined} />
            </FormField>
          )}
          {v.discountType === "FIXED" && (
            <FormField label="Amount off" htmlFor={`${uid}-dval`} error={errors.discountValue}>
              <MoneyInput id={`${uid}-dval`} currency={v.currency} value={v.discountValue} onValueChange={set("discountValue")} aria-invalid={errors.discountValue ? true : undefined} />
            </FormField>
          )}
          {v.discountType !== "NONE" && (
            <p className="num self-end pb-2 text-sm text-muted-foreground">
              {oneOff ? "Total" : "Each invoice"} after discount: <strong className="text-ink">{formatMoney(net.toFixed(2), v.currency)}</strong> (saves {formatMoney(discount.toFixed(2), v.currency)})
            </p>
          )}
        </div>
      </Panel>

      {oneOff && (
        <Panel title="Pay in stages (optional)">
          {stagesLocked ? (
            <p className="text-sm text-muted-foreground">A stage has been billed, so the stages are locked.</p>
          ) : null}
          {stages.length === 0 ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-sm text-muted-foreground">Leave empty to bill the whole amount in one invoice. Or split it, for example 30% at start, 40% at delivery and 30% after handover. A stage can be a percentage or a fixed amount.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => setStages([newStage("At start"), newStage("At delivery")])}>
                <Plus aria-hidden /> Split into stages
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <ul className="flex flex-col gap-2">
                {stages.map((s, i) => (
                  <li key={s.key} className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-line bg-surface p-3 md:grid-cols-[minmax(0,1fr)_7rem_9rem_10rem_9rem_2.5rem] md:items-center md:gap-2 md:border-0 md:bg-transparent md:p-0">
                    <div className="col-span-2 md:col-span-1">
                      <FormField label="Stage" htmlFor={`${s.key}-l`} labelClassName="md:sr-only">
                        <Input id={`${s.key}-l`} value={s.label} maxLength={120} disabled={stagesLocked} placeholder={`Stage ${i + 1}`} onChange={(e) => patchStage(s.key, { label: e.target.value })} />
                      </FormField>
                    </div>
                    <FormField label="Type" htmlFor={`${s.key}-k`} labelClassName="md:sr-only">
                      <NativeSelect id={`${s.key}-k`} value={s.kind} disabled={stagesLocked} onChange={(e) => patchStage(s.key, { kind: e.target.value as Stage["kind"], value: "" })}>
                        <option value="PERCENT">Percent</option>
                        <option value="FIXED">Fixed amount</option>
                      </NativeSelect>
                    </FormField>
                    <FormField label={s.kind === "PERCENT" ? "Percent" : "Amount"} htmlFor={`${s.key}-v`} labelClassName="md:sr-only">
                      {s.kind === "PERCENT" ? (
                        <Input id={`${s.key}-v`} inputMode="decimal" className="num text-right" disabled={stagesLocked} value={s.value} onChange={(e) => patchStage(s.key, { value: e.target.value.replace(/[^\d.]/g, "").slice(0, 6) })} />
                      ) : (
                        <MoneyInput id={`${s.key}-v`} currency={v.currency} disabled={stagesLocked} value={s.value} onValueChange={(x) => patchStage(s.key, { value: x })} />
                      )}
                    </FormField>
                    <FormField label="Bill on" htmlFor={`${s.key}-d`} labelClassName="md:sr-only">
                      <DateField id={`${s.key}-d`} value={s.billingDate} disabled={stagesLocked} onChange={(e) => patchStage(s.key, { billingDate: e.target.value })} />
                    </FormField>
                    <div className="col-span-2 flex items-center justify-between gap-2 md:contents">
                      <p className="num text-sm md:text-right">
                        <span className="mr-2 text-xs text-muted-foreground md:hidden">Comes to</span>
                        <span className="font-medium">{resolved?.ok ? formatMoney(resolved.amounts[i].toFixed(2), v.currency) : "–"}</span>
                      </p>
                      {!stagesLocked && (
                        <Button type="button" variant="ghost" size="icon" aria-label={`Remove stage ${i + 1}`} className="text-danger" onClick={() => setStages((x) => x.filter((y) => y.key !== s.key))}>
                          <Trash2 aria-hidden />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {!stagesLocked && (
                <div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setStages((x) => [...x, newStage()])}>
                    <Plus aria-hidden /> Add stage
                  </Button>
                </div>
              )}
              <p role="status" className={`num text-sm ${resolved?.ok ? "text-success" : "text-warning"}`}>
                Stages add up to {formatMoney(stageTotal.toFixed(2), v.currency)} of {formatMoney(net.toFixed(2), v.currency)}.
                {resolved && !resolved.ok && ` ${formatMoney(net.minus(stageTotal).toFixed(2), v.currency)} still to place.`}
              </p>
              {errors.milestones && (
                <p role="alert" className="text-sm text-danger">
                  {errors.milestones}
                </p>
              )}
            </div>
          )}
        </Panel>
      )}

      <Panel title="Sending">
        <div className="flex items-start gap-3">
          <Checkbox id={`${uid}-auto`} checked={v.autoSend} disabled={v.currency !== "NGN"} onCheckedChange={(c) => set("autoSend")(c === true)} className="mt-0.5" />
          <label htmlFor={`${uid}-auto`} className="text-sm">
            <span className="font-medium">Send each invoice to the client automatically</span>
            <span className="block text-muted-foreground">
              Off by default: invoices wait as drafts for you to review and send. When on, each one gets its number and is emailed to the client as soon as it is created.
              {v.currency !== "NGN" && " Available for naira agreements only, because a foreign-currency invoice needs its exchange rate typed first."}
            </span>
          </label>
        </div>
        {errors.autoSend && <p className="mt-2 text-xs text-danger">{errors.autoSend}</p>}
      </Panel>

      <Panel title="Notes">
        <FormField label="Notes" htmlFor={`${uid}-notes`} error={errors.notes} hint="For your team only. Not printed on invoices.">
          <Textarea id={`${uid}-notes`} rows={3} maxLength={2000} value={v.notes} onChange={(e) => set("notes")(e.target.value)} />
        </FormField>
      </Panel>

      <FormActionBar summary={<span>{oneOff ? "Total" : "Per invoice"} <strong className="font-heading text-base">{formatMoney(net.toFixed(2), v.currency)}</strong></span>}>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : agreementId ? "Save changes" : "Create agreement"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>
          Cancel
        </Button>
      </FormActionBar>
    </form>
  );
}
