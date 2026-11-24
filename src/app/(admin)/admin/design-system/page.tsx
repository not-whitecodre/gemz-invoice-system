import { connection } from "next/server";
import { DataList } from "@/components/data/data-list";
import { KeyValueList } from "@/components/data/key-value-list";
import { Pagination } from "@/components/data/pagination";
import { StatCard } from "@/components/data/stat-card";
import { EmptyState } from "@/components/empty-state";
import { FormActionBar } from "@/components/form-action-bar";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { InvoiceStatusBadge, StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import { ActionsDemo, FieldsDemo, LineItemsDemo, TabsDemo } from "./demos";

export const metadata = { title: "Design system" };
export const instant = false;

const BRAND = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const STATUS = ["success", "info", "warning", "overdue", "danger", "neutral"] as const;
const SURFACES = [
  ["canvas", "Page"], ["paper", "Panel"], ["surface-muted", "Header strip"], ["surface-sunken", "Sunken"], ["line", "Border"], ["chrome", "Top bar"],
] as const;

const SAMPLE = [
  { id: "1", number: "INV-2026-0012", client: "FMS Hydrodive Group", status: "SENT", amount: "1250.00", currency: "USD", due: "15 Dec 2026" },
  { id: "2", number: "INV-2026-0011", client: "Ticketswipe with a deliberately long company name to test wrapping", status: "OVERDUE", amount: "4500000.00", currency: "NGN", due: "30 Nov 2026" },
  { id: "3", number: "INV-2026-0010", client: "Ticketswipe", status: "PAID", amount: "250000.00", currency: "NGN", due: "10 Nov 2026" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <Panel title={title} className="scroll-mt-20">
      <div id={id}>{children}</div>
    </Panel>
  );
}

export default async function DesignSystemPage() {
  await connection();
  await requireStaff();

  return (
    <>
      <PageHeader
        title="Design system"
        description="The tokens and shared pieces every screen is built from. Change a token in src/styles/tokens.css and everything follows. Use this page to check a new piece at 320px, 768px and 1280px, in light and dark."
      />
      <div className="flex flex-col gap-4">
        <Section id="color" title="Colour">
          <p className="mb-2 text-sm text-muted-foreground">Brand ramp, sampled from the logo teal.</p>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {BRAND.map((step) => (
              <div key={step} className="text-center">
                <div className="h-12 rounded-md border border-line" style={{ background: `var(--brand-${step})` }} />
                <p className="mt-1 text-[0.7rem] text-muted-foreground">{step}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 mb-2 text-sm text-muted-foreground">Surfaces and lines.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {SURFACES.map(([token, label]) => (
              <div key={token}>
                <div className="h-12 rounded-md border border-line-strong" style={{ background: `var(--${token === "canvas" ? "canvas" : token})` }} />
                <p className="mt-1 text-[0.7rem] text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-3 text-sm">
            <span className="h-8 w-14 shrink-0 rounded-md border border-line" style={{ background: "var(--lime-400)" }} />
            Accent from the logo gradient: the quick-create button and small highlights only.
          </div>
        </Section>

        <Section id="type" title="Type and corners">
          <div className="flex flex-col gap-1">
            <p className="font-heading text-2xl font-semibold">Poppins heading, 24px</p>
            <p className="font-heading text-xl font-semibold">Poppins heading, 20px</p>
            <p className="font-heading text-base font-medium">Poppins panel title, 16px</p>
            <p className="text-sm">Inter body text, 14px. The UI and tables use this size.</p>
            <p className="text-xs text-muted-foreground">Inter helper text, 12px.</p>
            <p className="num text-sm">Tabular figures: 1,234,567.89 / 9,876,543.21</p>
            <p className="font-mono text-xs">Geist Mono for codes: INV-2026-0012</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
            {[["2px", "badge, tag"], ["3px", "tab, small control"], ["4px", "button, input, panel, card"]].map(([r, what]) => (
              <div key={r} className="flex items-center gap-2">
                <span className="size-8 border border-primary bg-secondary" style={{ borderRadius: r }} />
                {r} · {what}
              </div>
            ))}
          </div>
        </Section>

        <Section id="status" title="Status colours">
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
        </Section>

        <Section id="actions" title="Buttons, dialogs and toasts">
          <ActionsDemo />
        </Section>

        <Section id="fields" title="Fields and inputs">
          <FieldsDemo />
        </Section>

        <Section id="stats" title="Figures">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Unpaid" value={formatMoney("6250000", "NGN")} sub="12 invoices" tone="info" />
            <StatCard label="Overdue" value={formatMoney("4500000", "NGN")} sub="3 invoices" tone="overdue" />
            <StatCard label="Paid this month" value={formatMoney("1250", "USD")} sub="2 invoices" tone="success" />
            <StatCard label="Drafts" value="4" tone="neutral" />
          </div>
        </Section>

        <Section id="list" title="Lists: cards on phones, table from 768px">
          <DataList
            rows={SAMPLE}
            rowKey={(r) => r.id}
            href={() => "/admin/design-system"}
            columns={[
              { key: "n", header: "Invoice", cell: (r) => r.number },
              { key: "c", header: "Client", wrap: true, cell: (r) => r.client },
              { key: "s", header: "Status", cell: (r) => <InvoiceStatusBadge status={r.status} /> },
              { key: "d", header: "Due", cell: (r) => r.due },
              { key: "a", header: "Amount", align: "right", cell: (r) => formatMoney(r.amount, r.currency) },
            ]}
            card={(r) => (
              <>
                <p className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{r.number}</span>
                  <InvoiceStatusBadge status={r.status} />
                </p>
                <p className="mt-1 line-clamp-2 font-medium text-ink">{r.client}</p>
                <p className="mt-1 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Due {r.due}</span>
                  <span className="num font-medium">{formatMoney(r.amount, r.currency)}</span>
                </p>
              </>
            )}
          />
          <Pagination page={2} pages={5} total={96} noun="invoices" hrefFor={() => "/admin/design-system"} />
        </Section>

        <Section id="details" title="Details and tabs">
          <div className="grid gap-6 lg:grid-cols-2">
            <KeyValueList
              items={[
                { label: "Client", value: "FMS Hydrodive Group" },
                { label: "TIN", value: "12345678-0001" },
                { label: "Address", value: "12 Marina, Lagos Island, Lagos, Nigeria" },
                { label: "Empty values", value: "" },
              ]}
            />
            <TabsDemo />
          </div>
        </Section>

        <Section id="lines" title="Invoice line items (stacked on phones, one row from 768px)">
          <LineItemsDemo />
        </Section>

        <Section id="actionbar" title="Form action bar (sticky under long forms)">
          <FormActionBar
            sticky={false}
            summary={
              <>
                <p className="font-medium">Total: {formatMoney("1250000", "NGN")}</p>
                <p className="text-xs text-muted-foreground">2 lines</p>
              </>
            }
          >
            <Button variant="outline">Save as draft</Button>
            <Button>Save and send</Button>
            <Button variant="ghost">Cancel</Button>
          </FormActionBar>
        </Section>

        <Section id="states" title="Empty and loading">
          <div className="grid gap-4 lg:grid-cols-2">
            <EmptyState title="Nothing here yet" description="Empty states say what will appear and offer the next step." action={<Button size="sm">Add the first one</Button>} />
            <div className="flex flex-col gap-2" aria-hidden>
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-24" />
            </div>
          </div>
        </Section>
      </div>
    </>
  );
}
