"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { DateField } from "@/components/inputs/date-field";
import { LineItemsEditor } from "@/components/inputs/line-items-editor";
import { MoneyInput } from "@/components/inputs/money-input";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function FieldsDemo() {
  const [amount, setAmount] = useState("1500000.5");
  const [currency, setCurrency] = useState("NGN");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Client" htmlFor="ds-client" hint="Helper text sits here.">
        <Input id="ds-client" placeholder="Search clients" />
      </FormField>
      <FormField label="Amount (with error)" htmlFor="ds-err" error="Enter an amount above zero.">
        <Input id="ds-err" aria-invalid defaultValue="0" />
      </FormField>
      <FormField label="Currency" htmlFor="ds-cur">
        <NativeSelect id="ds-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {["NGN", "USD", "GBP", "EUR"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label="Amount" htmlFor="ds-money" hint={`Stored as "${amount || "0"}", shown with separators when you leave the field.`}>
        <MoneyInput id="ds-money" currency={currency} value={amount} onValueChange={setAmount} />
      </FormField>
      <FormField label="Due date" htmlFor="ds-date">
        <DateField id="ds-date" defaultValue="2026-12-15" />
      </FormField>
      <FormField label="Disabled" htmlFor="ds-dis">
        <Input id="ds-dis" disabled defaultValue="Read only" />
      </FormField>
      <div className="sm:col-span-2">
        <FormField label="Notes" htmlFor="ds-notes">
          <Textarea id="ds-notes" rows={3} placeholder="Shown on the invoice" />
        </FormField>
      </div>
    </div>
  );
}

export function ActionsDemo() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button>Create invoice</Button>
      <Button variant="outline">Cancel</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Void invoice</Button>
      <Button disabled>Disabled</Button>
      <Button variant="outline" onClick={() => toast.success("Saved")}>Success toast</Button>
      <Button variant="outline" onClick={() => toast.error("Couldn't send the email.")}>Error toast</Button>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="outline">Confirm dialog</Button>} />
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Void invoice INV-2026-0007?</AlertDialogTitle>
            <AlertDialogDescription>A voided invoice stays on record with its number, but can no longer be paid. This can&apos;t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invoice</AlertDialogCancel>
            <AlertDialogAction variant="destructive">Void invoice</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs defaultValue="all">
      <div className="max-w-full overflow-x-auto">
        <TabsList variant="line">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unpaid">Unpaid</TabsTrigger>
          <TabsTrigger value="overdue">Overdue</TabsTrigger>
          <TabsTrigger value="paid">Paid</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="all" className="pt-3 text-sm text-ink-soft">Tabs filter a list in place. On a phone the row scrolls sideways inside itself, never the page.</TabsContent>
      <TabsContent value="unpaid" className="pt-3 text-sm text-ink-soft">Unpaid invoices.</TabsContent>
      <TabsContent value="overdue" className="pt-3 text-sm text-ink-soft">Overdue invoices.</TabsContent>
      <TabsContent value="paid" className="pt-3 text-sm text-ink-soft">Paid invoices.</TabsContent>
    </Tabs>
  );
}

export function LineItemsDemo() {
  const [currency, setCurrency] = useState("NGN");
  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-40">
        <FormField label="Invoice currency" htmlFor="ds-li-cur">
          <NativeSelect id="ds-li-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option>NGN</option>
            <option>USD</option>
          </NativeSelect>
        </FormField>
      </div>
      <LineItemsEditor currency={currency} />
    </div>
  );
}
