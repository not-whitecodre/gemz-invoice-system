import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { connection } from "next/server";
import { DataList } from "@/components/data/data-list";
import { FilterBar } from "@/components/data/filter-bar";
import { Pagination } from "@/components/data/pagination";
import { EmptyState } from "@/components/empty-state";
import { DateField } from "@/components/inputs/date-field";
import { NativeSelect } from "@/components/native-select";
import { PageHeader } from "@/components/page-header";
import { InvoiceStatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { parseInvoiceFilters } from "@/lib/invoice-filters";
import { INVOICE_FILTERS, displayStatus } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { CURRENCIES } from "@/lib/validation";
import { canEditBilling } from "@/lib/roles";
import { cn } from "@/lib/utils";

export const metadata = { title: "Invoices" };
export const instant = false;

const PAGE_SIZE = 20;

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; currency?: string; from?: string; to?: string; client?: string }> }) {
  await connection();
  const session = await requireStaff();
  const { q = "", status, page: pageParam, currency: currencyParam, from: fromParam, to: toParam, client: clientParam } = await searchParams;
  const { search, filter, currency, from, to, clientId, where, filtered } = parseInvoiceFilters({ q, status, currency: currencyParam, from: fromParam, to: toParam, client: clientParam });
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const clients = await prisma.client.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });

  const [total, invoices] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { client: { select: { name: true } } },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const canEdit = canEditBilling(session.user.role);

  const link = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { q: search || undefined, status: filter === "all" ? undefined : filter, currency, from, to, client: clientId, page: undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const qs = params.toString();
    return `/admin/invoices${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Everything Gemz has billed. A sent invoice is locked; to change one, void it and raise a new one."
        actions={
          <>
            <a href={`/api/export/invoices${link({ page: undefined }).replace("/admin/invoices", "")}`} className={cn(buttonVariants({ variant: "outline" }))}>
              <Download aria-hidden /> Export
            </a>
            {canEdit && (
              <Link href="/admin/invoices/new" className={cn(buttonVariants())}>
                <Plus aria-hidden /> New invoice
              </Link>
            )}
          </>
        }
      />

      <nav aria-label="Filter by status" className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {INVOICE_FILTERS.map((f) => (
          <Link
            key={f.key}
            href={link({ status: f.key === "all" ? undefined : f.key })}
            aria-current={f.key === filter ? "page" : undefined}
            className={cn(
              "inline-flex h-8 shrink-0 items-center rounded-sm border px-3 text-sm pointer-coarse:h-10",
              f.key === filter ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-paper text-ink hover:bg-surface",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <FilterBar action="/admin/invoices" q={search} placeholder="Search number, client or reference" hidden={filter === "all" ? undefined : { status: filter }}>
        <NativeSelect name="client" aria-label="Client" defaultValue={clientId ?? ""} className="w-auto min-w-0 max-w-full basis-40 flex-1 sm:flex-none">
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="currency" aria-label="Currency" defaultValue={currency ?? ""} className="w-auto">
          <option value="">All currencies</option>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </NativeSelect>
        <DateField name="from" aria-label="Issued from" defaultValue={from ?? ""} className="w-auto" />
        <DateField name="to" aria-label="Issued to" defaultValue={to ?? ""} className="w-auto" />
      </FilterBar>

      {invoices.length === 0 ? (
        <EmptyState
          title={filtered ? "No invoices match" : "No invoices yet"}
          description={filtered ? "Try a different search or filter." : "Create the first one. It stays a draft until you send it."}
          action={!filtered && canEdit ? <Link href="/admin/invoices/new" className={cn(buttonVariants({ size: "sm" }))}>New invoice</Link> : undefined}
        />
      ) : (
        <>
          <DataList
            rows={invoices}
            rowKey={(i) => i.id}
            href={(i) => `/admin/invoices/${i.id}`}
            columns={[
              { key: "number", header: "Number", cell: (i) => i.number ?? "Draft" },
              { key: "client", header: "Client", wrap: true, cell: (i) => i.client.name },
              { key: "issued", header: "Issued", cell: (i) => formatDate(i.issueDate) },
              { key: "due", header: "Due", cell: (i) => formatDate(i.dueDate) },
              { key: "status", header: "Status", cell: (i) => <InvoiceStatusBadge status={displayStatus(i)} /> },
              { key: "total", header: "Total", align: "right", cell: (i) => formatMoney(i.total.toString(), i.currency) },
            ]}
            card={(i) => (
              <>
                <p className="flex items-start justify-between gap-2 font-medium text-ink">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{i.client.name}</span>
                  <span className="num shrink-0">{formatMoney(i.total.toString(), i.currency)}</span>
                </p>
                <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {i.number ?? "Draft"} · due {formatDate(i.dueDate)}
                  </span>
                  <InvoiceStatusBadge status={displayStatus(i)} />
                </p>
              </>
            )}
          />
          <Pagination page={page} pages={pages} total={total} noun="invoices" hrefFor={(n) => link({ page: String(n) })} />
        </>
      )}
    </>
  );
}
