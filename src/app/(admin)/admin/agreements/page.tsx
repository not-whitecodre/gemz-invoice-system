import Link from "next/link";
import { Plus } from "lucide-react";
import { connection } from "next/server";
import { DataList } from "@/components/data/data-list";
import { FilterBar } from "@/components/data/filter-bar";
import { Pagination } from "@/components/data/pagination";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import type { Prisma } from "@/generated/prisma/client";
import { AgreementStatusBadge } from "@/components/status-badge";
import { CYCLE_LABEL, netAmount, type Cycle } from "@/lib/agreements";
import { requireStaff } from "@/lib/dal";
import { todayIso, toDbDate } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { BillAllDueButton } from "./bill-buttons";

export const metadata = { title: "Agreements" };
export const instant = false;

const PAGE_SIZE = 20;
const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
  { key: "ended", label: "Ended" },
] as const;

export default async function AgreementsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await connection();
  const session = await requireStaff();
  const { q = "", status, page: pageParam } = await searchParams;
  const search = q.trim().slice(0, 100);
  const filter = FILTERS.find((f) => f.key === status)?.key ?? "all";
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const where: Prisma.AgreementWhereInput = {
    ...(filter !== "all" && { status: filter.toUpperCase() as "ACTIVE" | "PAUSED" | "ENDED" }),
    ...(search && { OR: [{ title: { contains: search, mode: "insensitive" } }, { client: { name: { contains: search, mode: "insensitive" } } }, { product: { name: { contains: search, mode: "insensitive" } } }] }),
  };
  const [total, agreements] = await Promise.all([
    prisma.agreement.count({ where }),
    prisma.agreement.findMany({ where, orderBy: [{ status: "asc" }, { createdAt: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { client: { select: { name: true } }, product: { select: { name: true } } } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const canEdit = canEditBilling(session.user.role);
  const dueWhere: Prisma.AgreementWhereInput = { status: "ACTIVE", nextBillingDate: { lte: toDbDate(todayIso()) } };
  const [dueCount, dueAutoSend] = canEdit ? await Promise.all([prisma.agreement.count({ where: dueWhere }), prisma.agreement.count({ where: { ...dueWhere, autoSend: true, currency: "NGN" } })]) : [0, 0];
  const price = (a: (typeof agreements)[number]) => formatMoney(netAmount(a.amount.toString(), a.discountType, a.discountValue?.toString() ?? "").toFixed(2), a.currency);
  const next = (a: (typeof agreements)[number]) => (a.nextBillingDate ? formatDate(a.nextBillingDate) : "–");

  const link = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { q: search || undefined, status: filter === "all" ? undefined : filter, page: undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const qs = params.toString();
    return `/admin/agreements${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Agreements"
        description="How each client pays for each product. Invoices are raised from these."
        actions={canEdit && <Link href="/admin/agreements/new" className={cn(buttonVariants({ variant: dueCount > 0 ? "outline" : "default" }))}><Plus aria-hidden /> New agreement</Link>}
      />
      {canEdit && dueCount > 0 && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning">
          <p>{dueCount} {dueCount === 1 ? "agreement is" : "agreements are"} due to be billed.</p>
          <BillAllDueButton count={dueCount} autoSendCount={dueAutoSend} />
        </div>
      )}
      <nav aria-label="Filter by status" className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={link({ status: f.key === "all" ? undefined : f.key })}
            aria-current={f.key === filter ? "page" : undefined}
            className={cn("inline-flex h-8 shrink-0 items-center rounded-sm border px-3 text-sm pointer-coarse:h-10", f.key === filter ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-paper text-ink hover:bg-surface")}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <FilterBar action="/admin/agreements" q={search} placeholder="Search title, client or product" hidden={filter === "all" ? undefined : { status: filter }} />

      {agreements.length === 0 ? (
        <EmptyState
          title={search || filter !== "all" ? "No agreements match" : "No agreements yet"}
          description={search || filter !== "all" ? "Try a different search or status." : "Create one to describe how a client pays for a product."}
          action={!search && filter === "all" && canEdit ? <Link href="/admin/agreements/new" className={cn(buttonVariants({ size: "sm" }))}>New agreement</Link> : undefined}
        />
      ) : (
        <>
          <DataList
            rows={agreements}
            rowKey={(a) => a.id}
            href={(a) => `/admin/agreements/${a.id}`}
            columns={[
              { key: "title", header: "Agreement", wrap: true, cell: (a) => a.title },
              { key: "client", header: "Client", wrap: true, cell: (a) => a.client.name },
              { key: "product", header: "Product", wrap: true, cell: (a) => a.product.name },
              { key: "cycle", header: "Billed", cell: (a) => CYCLE_LABEL[a.cycle as Cycle] },
              { key: "next", header: "Next bill", cell: next },
              { key: "status", header: "Status", cell: (a) => <AgreementStatusBadge status={a.status} /> },
              { key: "amount", header: "Amount", align: "right", cell: price },
            ]}
            card={(a) => (
              <>
                <p className="flex items-start justify-between gap-2 font-medium text-ink">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{a.title}</span>
                  <span className="num shrink-0">{price(a)}</span>
                </p>
                <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">{a.client.name} · {a.product.name}</p>
                <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{CYCLE_LABEL[a.cycle as Cycle]} · next {next(a)}</span>
                  <AgreementStatusBadge status={a.status} />
                </p>
              </>
            )}
          />
          <Pagination page={page} pages={pages} total={total} noun="agreements" hrefFor={(n) => link({ page: String(n) })} />
        </>
      )}
    </>
  );
}
