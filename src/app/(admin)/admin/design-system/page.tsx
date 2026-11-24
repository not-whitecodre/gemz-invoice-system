import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { InvoiceStatusBadge, StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireStaff } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import { connection } from "next/server";

export const metadata = { title: "Design system" };

const BRAND = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const STATUS = ["success", "info", "warning", "overdue", "danger", "neutral"] as const;

export const instant = false;

export default async function DesignSystemPage() {
  await connection();
  await requireStaff();

  return (
    <>
      <PageHeader title="Design system" description="Live reference for the tokens and shared pieces. Change a token in src/styles/tokens.css and everything follows." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Brand ramp (from the logo teal)">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {BRAND.map((step) => (
              <div key={step} className="text-center">
                <div className="h-12 rounded-md border border-line" style={{ background: `var(--brand-${step})` }} />
                <p className="mt-1 text-[0.7rem] text-muted-foreground">{step}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 text-sm">
            <span className="h-8 w-14 rounded-md border border-line" style={{ background: "var(--lime-400)" }} />
            Accent from the logo gradient, used sparingly
          </div>
        </Panel>

        <Panel title="Status colours">
          <div className="flex flex-wrap gap-2">
            {STATUS.map((tone) => (
              <StatusBadge key={tone} tone={tone}>
                {tone}
              </StatusBadge>
            ))}
          </div>
          <p className="mt-4 mb-2 text-sm text-muted-foreground">Invoice states</p>
          <div className="flex flex-wrap gap-2">
            {["DRAFT", "SENT", "PARTLY_PAID", "PAID", "OVERDUE", "VOID"].map((s) => (
              <InvoiceStatusBadge key={s} status={s} />
            ))}
          </div>
        </Panel>

        <Panel title="Buttons and fields (2px to 4px corners)">
          <div className="flex flex-wrap gap-2">
            <Button>Create invoice</Button>
            <Button variant="outline">Cancel</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Void invoice</Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <FormField label="Client" htmlFor="ds-client" hint="Helper text sits here.">
              <Input id="ds-client" placeholder="Search clients" />
            </FormField>
            <FormField label="Amount" htmlFor="ds-amount" error="Enter an amount above zero.">
              <Input id="ds-amount" aria-invalid defaultValue="0" />
            </FormField>
          </div>
        </Panel>

        <Panel title="Money and tables">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs tracking-wide text-muted-foreground uppercase">
                <th className="py-2 font-medium">Item</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-line">
                <td className="py-2">Monthly support</td>
                <td className="num py-2 text-right">{formatMoney("250000", "NGN")}</td>
              </tr>
              <tr className="border-b border-line">
                <td className="py-2">Hosting</td>
                <td className="num py-2 text-right">{formatMoney("150", "USD")}</td>
              </tr>
              <tr>
                <td className="py-2 font-medium">VAT (7.5%)</td>
                <td className="num py-2 text-right font-medium">{formatMoney("18750", "NGN")}</td>
              </tr>
            </tbody>
          </table>
        </Panel>

        <div className="xl:col-span-2">
          <EmptyState title="Nothing here yet" description="Empty states explain what will appear and offer the next step." action={<Button size="sm">Add the first one</Button>} />
        </div>
      </div>
    </>
  );
}
