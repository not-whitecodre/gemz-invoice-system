import Link from "next/link";
import { connection } from "next/server";
import { StatCard } from "@/components/data/stat-card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { requireStaff } from "@/lib/dal";
import { todayIso } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { BUCKETS, BUCKET_LABEL, getAttention, getReceivables, type Bucket } from "@/lib/reports";
import { cn } from "@/lib/utils";
import Decimal from "decimal.js";

export const metadata = { title: "Overview" };
export const instant = false;

const BUCKET_COLOUR: Record<Bucket, string> = { current: "bg-info", d30: "bg-warning", d60: "bg-overdue", d90: "bg-danger" };
const money = (v: Decimal, c: string) => formatMoney(v.toFixed(2), c);

export default async function OverviewPage() {
  await connection();
  const session = await requireStaff();
  const first = (session.user.name ?? "").split(" ")[0] || "there";
  const [figures, attention, invoiceCount] = await Promise.all([getReceivables(), getAttention(), prisma.invoice.count()]);
  const today = todayIso();
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());
  const needs = [
    { n: attention.agreementsDue, label: "agreements are due to be billed", href: "/admin/agreements" },
    { n: attention.agreementDrafts, label: "drafts from agreements are waiting for review", href: "/admin/invoices?status=draft" },
  ].filter((x) => x.n > 0);
  const nothing = needs.length === 0 && attention.overdueList.length === 0 && attention.failedEmails.length === 0;

  return (
    <>
      <PageHeader title={`Hello, ${first}`} description="Receivables at a glance. Each currency is counted on its own and never added to another." />

      {invoiceCount === 0 ? (
        <EmptyState title="No invoices yet" description="Add a client, then products and agreements, then raise the first invoice." />
      ) : (
        <div className="flex flex-col gap-4">
          {figures.map((f) => {
            const link = (extra: string) => `/admin/invoices?${extra}&currency=${f.currency}`;
            return (
              <section key={f.currency} aria-labelledby={`cur-${f.currency}`} className="flex flex-col gap-3">
                <h2 id={`cur-${f.currency}`} className="font-heading text-base font-medium text-ink">
                  {f.currency}
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Link href={link("status=unpaid")} className="block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <StatCard label="Owed to you" value={money(f.outstanding, f.currency)} sub={`${f.invoices} unpaid ${f.invoices === 1 ? "invoice" : "invoices"}`} tone="info" />
                  </Link>
                  <Link href={link("status=overdue")} className="block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <StatCard label="Overdue" value={money(f.overdue, f.currency)} sub={`${f.overdueInvoices} ${f.overdueInvoices === 1 ? "invoice" : "invoices"}`} tone="overdue" />
                  </Link>
                  <StatCard label={`Received in ${monthName}`} value={money(f.received, f.currency)} tone="success" />
                </div>
                <Panel title={`Ageing (${f.currency})`}>
                  {f.outstanding.isZero() ? (
                    <p className="text-sm text-muted-foreground">Nothing is owed in {f.currency}.</p>
                  ) : (
                    <>
                      <div className="flex h-2.5 overflow-hidden rounded-sm bg-sunken" role="img" aria-label={`Ageing of ${money(f.outstanding, f.currency)} owed`}>
                        {BUCKETS.map((b) => (f.buckets[b].amount.gt(0) ? <span key={b} className={cn(BUCKET_COLOUR[b])} style={{ width: `${f.buckets[b].amount.div(f.outstanding).times(100).toFixed(2)}%` }} /> : null))}
                      </div>
                      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                        {BUCKETS.map((b) => (
                          <div key={b} className="flex items-start gap-2">
                            <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-xs", BUCKET_COLOUR[b])} aria-hidden />
                            <div>
                              <dt className="text-muted-foreground">{BUCKET_LABEL[b]}</dt>
                              <dd className="num font-medium">{money(f.buckets[b].amount, f.currency)}</dd>
                              <dd className="text-xs text-muted-foreground">{f.buckets[b].count} {f.buckets[b].count === 1 ? "invoice" : "invoices"}</dd>
                            </div>
                          </div>
                        ))}
                      </dl>
                    </>
                  )}
                </Panel>
              </section>
            );
          })}

          <Panel title="Needs attention">
            {nothing ? (
              <p className="text-sm text-muted-foreground">Nothing needs attention. No overdue invoices and no failed emails.</p>
            ) : (
              <div className="flex flex-col gap-4 text-sm">
                {needs.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {needs.map((x) => (
                      <li key={x.href}>
                        <Link href={x.href} className="inline-flex min-h-8 items-center text-brand-700 hover:underline dark:text-brand-300">
                          <strong className="mr-1">{x.n}</strong> {x.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {attention.overdueList.length > 0 && (
                  <div>
                    <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Longest overdue</h3>
                    <ul className="divide-y divide-line">
                      {attention.overdueList.map((i) => {
                        const days = Math.round((new Date(`${today}T00:00:00Z`).getTime() - i.dueDate.getTime()) / 86_400_000);
                        return (
                          <li key={i.id}>
                            <Link href={`/admin/invoices/${i.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2">
                              <span className="min-w-0">
                                <span className="font-medium text-brand-700 dark:text-brand-300">{i.number}</span> <span className="[overflow-wrap:anywhere] text-muted-foreground">{i.client.name}</span>
                              </span>
                              <span className="text-xs text-overdue">{days} {days === 1 ? "day" : "days"} late · due {formatDate(i.dueDate)}</span>
                              <span className="num ml-auto">{formatMoney(new Decimal(i.total.toString()).minus(i.amountPaid.toString()).toFixed(2), i.currency)}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {attention.failedEmails.length > 0 && (
                  <div>
                    <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Emails that failed in the last 14 days</h3>
                    <ul className="divide-y divide-line">
                      {attention.failedEmails.map((m) => (
                        <li key={m.invoiceId}>
                          <Link href={`/admin/invoices/${m.invoiceId}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 py-2">
                            <span><span className="font-medium text-brand-700 dark:text-brand-300">{m.invoice.number}</span> <span className="text-muted-foreground [overflow-wrap:anywhere]">to {m.toEmail}</span></span>
                            <span className="text-xs text-danger">Open to resend</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
