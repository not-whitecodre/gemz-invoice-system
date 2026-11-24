import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { requireStaff } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import { connection } from "next/server";

export const instant = false;

export default async function OverviewPage() {
  await connection();
  const session = await requireStaff();
  const first = (session.user.name ?? "").split(" ")[0] || "there";

  return (
    <>
      <PageHeader title={`Hello, ${first}`} description="Receivables at a glance. Figures fill in once invoices exist." />
      <div className="grid gap-4 lg:grid-cols-2">
        {(["NGN", "USD"] as const).map((currency) => (
          <Panel key={currency} title={`Total receivables (${currency})`}>
            <p className="text-sm text-muted-foreground">Total unpaid invoices</p>
            <p className="num mt-1 font-heading text-2xl font-semibold text-ink">{formatMoney("0", currency)}</p>
            <div className="mt-4 h-2 rounded-sm bg-sunken" />
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-info" aria-hidden />
                Current <span className="num font-medium">{formatMoney("0", currency)}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs bg-overdue" aria-hidden />
                Overdue <span className="num font-medium">{formatMoney("0", currency)}</span>
              </span>
            </div>
          </Panel>
        ))}
      </div>
      <div className="mt-4">
        <EmptyState title="No invoices yet" description="Add a client, then products and agreements, then raise the first invoice." />
      </div>
    </>
  );
}
