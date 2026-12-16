"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PLACEHOLDERS, renderTemplate, timingText } from "@/lib/reminder-template";
import type { ReminderInput } from "@/lib/validation";
import { saveRemindersAction } from "./actions";

type Row = { key: string; dir: "before" | "on" | "after"; days: string };
const toRow = (key: string, step: number): Row => ({ key, dir: step < 0 ? "before" : step === 0 ? "on" : "after", days: step === 0 ? "" : String(Math.abs(step)) });
const toStep = (r: Row): number => (r.dir === "on" ? 0 : (r.dir === "before" ? -1 : 1) * (Number.parseInt(r.days, 10) || 0));

export function RemindersForm({ initial, waiting }: { initial: ReminderInput; waiting: number }) {
  const uid = useId();
  const counter = useRef(1);
  const [pending, start] = useTransition();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [rows, setRows] = useState<Row[]>(initial.steps.map((s, i) => toRow(`saved-${i}`, s)));
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const patch = (key: string, change: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const sample = { client: "Ada Obi", number: "INV-2026-0042", balance: "₦250,000.00", due_date: "16 Dec 2026", timing: timingText(7), link: "https://invoices.example.com/i/abc123", company: "Gemz Software" };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    start(async () => {
      const result = await saveRemindersAction({ enabled, steps: rows.map(toStep), subject, body });
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        return;
      }
      toast.success(enabled ? "Reminders saved and on" : "Reminders saved (off)");
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4" noValidate>
      {formError && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      )}
      <Panel title="Switch">
        <div className="flex items-start gap-3">
          <Checkbox id={`${uid}-on`} checked={enabled} onCheckedChange={(c) => setEnabled(c === true)} className="mt-0.5" />
          <label htmlFor={`${uid}-on`} className="text-sm">
            <span className="font-medium">Send payment reminders automatically</span>
            <span className="block text-muted-foreground">Checked once a day. Each reminder goes out once per invoice, and only for sent or part-paid invoices.</span>
          </label>
        </div>
        {!initial.enabled && waiting > 0 && (
          <p role="status" className="mt-3 rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning">
            Heads up: if reminders were on now, {waiting} {waiting === 1 ? "reminder" : "reminders"} would go out at the next daily run, because {waiting === 1 ? "that invoice is" : "those invoices are"} already at a reminder step.
          </p>
        )}
      </Panel>

      <Panel title="When">
        <ul className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <li key={r.key} className="flex flex-wrap items-center gap-2">
              {r.dir !== "on" && (
                <>
                  <label htmlFor={`${r.key}-d`} className="sr-only">Days for reminder {i + 1}</label>
                  <Input id={`${r.key}-d`} inputMode="numeric" className="num w-20 text-right" value={r.days} maxLength={3} onChange={(e) => patch(r.key, { days: e.target.value.replace(/\D/g, "") })} />
                </>
              )}
              <label htmlFor={`${r.key}-w`} className="sr-only">When for reminder {i + 1}</label>
              <NativeSelect id={`${r.key}-w`} value={r.dir} className="w-auto" onChange={(e) => patch(r.key, { dir: e.target.value as Row["dir"] })}>
                <option value="before">{r.days === "1" ? "day" : "days"} before the due date</option>
                <option value="on">On the due date</option>
                <option value="after">{r.days === "1" ? "day" : "days"} after the due date</option>
              </NativeSelect>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove reminder ${i + 1}`} className="text-danger" onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No reminders yet.</p>}
        {errors.steps && <p role="alert" className="mt-2 text-sm text-danger">{errors.steps}</p>}
        <div className="mt-3">
          <Button type="button" variant="outline" size="sm" disabled={rows.length >= 8} onClick={() => setRows((x) => [...x, { key: `${uid}-${counter.current++}`, dir: "after", days: "" }])}>
            <Plus aria-hidden /> Add a reminder
          </Button>
        </div>
      </Panel>

      <Panel title="Wording">
        <div className="flex flex-col gap-4">
          <FormField label="Subject" htmlFor={`${uid}-subject`} error={errors.subject}>
            <Input id={`${uid}-subject`} value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} aria-invalid={errors.subject ? true : undefined} />
          </FormField>
          <FormField label="Message" htmlFor={`${uid}-body`} error={errors.body} hint="The invoice PDF is attached automatically.">
            <Textarea id={`${uid}-body`} rows={10} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} aria-invalid={errors.body ? true : undefined} />
          </FormField>
          <p className="text-xs text-muted-foreground">
            Fill-ins you can use, written in curly brackets:{" "}
            {PLACEHOLDERS.map((p, i) => (
              <span key={p.key}>
                <code className="rounded-sm bg-sunken px-1">{`{${p.key}}`}</code> {p.hint}
                {i < PLACEHOLDERS.length - 1 ? "; " : "."}
              </span>
            ))}
          </p>
        </div>
      </Panel>

      <Panel title="Preview">
        <p className="text-xs text-muted-foreground">With example details, for a reminder sent 7 days after the due date.</p>
        <p className="mt-2 text-sm font-medium text-ink [overflow-wrap:anywhere]">{renderTemplate(subject, sample)}</p>
        <p className="mt-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{renderTemplate(body, sample)}</p>
      </Panel>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save reminders"}
        </Button>
      </div>
    </form>
  );
}
