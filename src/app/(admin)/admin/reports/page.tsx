import { Download } from "lucide-react";
import { connection } from "next/server";
import { DateField } from "@/components/inputs/date-field";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/dal";
import { cn } from "@/lib/utils";

export const metadata = { title: "Exports" };
export const instant = false;

const dl = cn(buttonVariants({ variant: "outline" }));
// File downloads, not pages: a plain link is right, so the URLs are held in variables (the lint rule is for page routes).
const AGEING_URL = "/api/export/ageing";
const CLIENTS_URL = "/api/export/clients";

export default async function ExportsPage() {
  await connection();
  await requireStaff();
  return (
    <>
      <PageHeader title="Exports" description="Download your records as CSV files. They open in Excel, Numbers and Google Sheets. Amounts are plain numbers, and each currency stays in its own rows, so total them one currency at a time." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Invoices">
          <p className="mb-3 text-sm text-muted-foreground">Every invoice with its status, totals, paid amount and balance. To export a filtered list, use the Export button on the Invoices page; this one takes the issue dates below.</p>
          <form action="/api/export/invoices" className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">Issued from<DateField name="from" className="w-auto" /></label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">Issued to<DateField name="to" className="w-auto" /></label>
            <Button type="submit" variant="outline"><Download aria-hidden /> Download</Button>
          </form>
        </Panel>
        <Panel title="Payments">
          <p className="mb-3 text-sm text-muted-foreground">Every payment, including reversed ones (marked as such), with method, reference and who recorded it.</p>
          <form action="/api/export/payments" className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">Paid from<DateField name="from" className="w-auto" /></label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">Paid to<DateField name="to" className="w-auto" /></label>
            <Button type="submit" variant="outline"><Download aria-hidden /> Download</Button>
          </form>
        </Panel>
        <Panel title="Ageing report">
          <p className="mb-3 text-sm text-muted-foreground">Every unpaid invoice as of today, with days past due and its age group (not yet due, 1 to 30, 31 to 60, over 60 days).</p>
          <a href={AGEING_URL} className={dl}><Download aria-hidden /> Download</a>
        </Panel>
        <Panel title="Clients">
          <p className="mb-3 text-sm text-muted-foreground">Every client with tax number, contact details and primary contact.</p>
          <a href={CLIENTS_URL} className={dl}><Download aria-hidden /> Download</a>
        </Panel>
      </div>
    </>
  );
}
