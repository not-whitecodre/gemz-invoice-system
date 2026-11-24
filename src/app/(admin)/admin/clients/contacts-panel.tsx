"use client";

import { useState, useTransition } from "react";
import { Mail, Phone, Plus, Star } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { Panel } from "@/components/panel";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { makePrimaryContactAction, removeContactAction, saveContactAction } from "./actions";

export type ContactRow = { id: string; name: string; email: string; phone: string | null; role: string | null; isPrimary: boolean };
type Draft = { id: string | null; name: string; email: string; phone: string; role: string };
const BLANK: Draft = { id: null, name: "", email: "", phone: "", role: "" };

export function ContactsPanel({ clientId, contacts, canEdit }: { clientId: string; contacts: ContactRow[]; canEdit: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ContactRow | null>(null);
  const [pending, start] = useTransition();

  function open(next: Draft) {
    setDraft(next);
    setErrors({});
    setFormError(null);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    start(async () => {
      const result = await saveContactAction(clientId, draft.id, { name: draft.name, email: draft.email, phone: draft.phone, role: draft.role });
      if (!result.ok) {
        setErrors(result.fields ?? {});
        setFormError(result.error);
        return;
      }
      toast.success(draft.id ? "Contact updated" : "Contact added");
      setDraft(null);
    });
  }

  function makePrimary(id: string) {
    start(async () => {
      const result = await makePrimaryContactAction(clientId, id);
      if (result.ok) toast.success("Primary contact changed");
      else toast.error(result.error);
    });
  }

  function remove() {
    if (!removing) return;
    start(async () => {
      const result = await removeContactAction(clientId, removing.id);
      if (result.ok) toast.success("Contact removed");
      else toast.error(result.error);
      setRemoving(null);
    });
  }

  const input = (key: "name" | "email" | "phone" | "role", label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <FormField label={label} htmlFor={`contact-${key}`} error={errors[key]}>
      <Input
        id={`contact-${key}`}
        value={draft?.[key] ?? ""}
        onChange={(e) => setDraft((d) => (d ? { ...d, [key]: e.target.value } : d))}
        aria-invalid={errors[key] ? true : undefined}
        {...props}
      />
    </FormField>
  );

  return (
    <Panel
      title="Contacts"
      action={
        canEdit && !draft ? (
          <Button size="sm" variant="outline" onClick={() => open(BLANK)}>
            <Plus aria-hidden /> Add contact
          </Button>
        ) : undefined
      }
      bodyClassName="p-0"
    >
      {draft && (
        <form onSubmit={save} noValidate className="flex flex-col gap-3 border-b border-line bg-surface p-4">
          <p className="text-sm font-medium">{draft.id ? "Edit contact" : "New contact"}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {input("name", "Name", { required: true, maxLength: 120, autoFocus: true })}
            {input("email", "Email", { type: "email", required: true, maxLength: 254 })}
            {input("phone", "Phone", { type: "tel", maxLength: 40 })}
            {input("role", "Role", { maxLength: 80 })}
          </div>
          {formError && (
            <p role="alert" className="text-sm text-danger">
              {formError}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Save contact"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {contacts.length === 0 && !draft ? (
        <div className="p-4">
          <EmptyState
            title="No contacts yet"
            description="Add the person who receives this client's invoices. The first contact added becomes the primary one."
            action={canEdit ? <Button size="sm" onClick={() => open(BLANK)}>Add contact</Button> : undefined}
          />
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                  {c.name}
                  {c.role && <span className="font-normal text-muted-foreground">{c.role}</span>}
                  {c.isPrimary && <StatusBadge tone="info">Primary</StatusBadge>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-ink-soft">
                  <span className="flex items-center gap-1.5 break-all">
                    <Mail className="size-3.5 shrink-0" aria-hidden /> {c.email}
                  </span>
                  {c.phone && (
                    <span className="flex items-center gap-1.5">
                      <Phone className="size-3.5 shrink-0" aria-hidden /> {c.phone}
                    </span>
                  )}
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-1.5">
                  {!c.isPrimary && (
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => makePrimary(c.id)}>
                      <Star aria-hidden /> Make primary
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => open({ id: c.id, name: c.name, email: c.email, phone: c.phone ?? "", role: c.role ?? "" })}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" className="text-danger" onClick={() => setRemoving(c)}>
                    Remove
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They won&apos;t be offered as an invoice recipient any more. Invoices already sent keep the address they were sent to.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove} disabled={pending}>
              Remove contact
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}
