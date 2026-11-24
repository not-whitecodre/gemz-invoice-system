import Link from "next/link";
import { Plus } from "lucide-react";
import { connection } from "next/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { DataList } from "@/components/data/data-list";
import { FilterBar } from "@/components/data/filter-bar";
import { Pagination } from "@/components/data/pagination";
import { buttonVariants } from "@/components/ui/button";
import type { Prisma } from "@/generated/prisma/client";
import { requireStaff } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { cn } from "@/lib/utils";

export const metadata = { title: "Clients" };
export const instant = false;

const PAGE_SIZE = 20;

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; archived?: string; page?: string }> }) {
  await connection();
  const session = await requireStaff();
  const { q = "", archived, page: pageParam } = await searchParams;
  const search = q.trim().slice(0, 100);
  const showArchived = archived === "1";
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const where: Prisma.ClientWhereInput = {
    isArchived: showArchived,
    ...(search && {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { legalName: { contains: search, mode: "insensitive" } },
        { contacts: { some: { OR: [{ name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }] } } },
      ],
    }),
  };

  const [total, clients] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { contacts: { where: { isPrimary: true }, take: 1 }, _count: { select: { invoices: true } } },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const canEdit = canEditBilling(session.user.role);

  const link = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { q: search || undefined, archived: showArchived ? "1" : undefined, page: undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const qs = params.toString();
    return `/admin/clients${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Clients"
        description="The companies Gemz bills."
        actions={
          canEdit && (
            <Link href="/admin/clients/new" className={cn(buttonVariants())}>
              <Plus aria-hidden /> Add client
            </Link>
          )
        }
      />

      <FilterBar action="/admin/clients" q={search} placeholder="Search by client or contact" hidden={showArchived ? { archived: "1" } : undefined}>
        <Link href={link({ archived: showArchived ? undefined : "1", page: undefined })} className={cn(buttonVariants({ variant: "ghost" }))}>
          {showArchived ? "Show active" : "Show archived"}
        </Link>
      </FilterBar>

      {clients.length === 0 ? (
        <EmptyState
          title={search ? "No clients match that search" : showArchived ? "No archived clients" : "No clients yet"}
          description={search ? "Try a different name or email." : showArchived ? undefined : "Add the first company Gemz bills."}
          action={!search && !showArchived && canEdit ? <Link href="/admin/clients/new" className={cn(buttonVariants({ size: "sm" }))}>Add client</Link> : undefined}
        />
      ) : (
        <>
          <DataList
            rows={clients}
            rowKey={(c) => c.id}
            href={(c) => `/admin/clients/${c.id}`}
            columns={[
              { key: "name", header: "Client", cell: (c) => c.name },
              { key: "contact", header: "Primary contact", wrap: true, cell: (c) => (c.contacts[0] ? `${c.contacts[0].name} · ${c.contacts[0].email}` : c.email ?? "—") },
              { key: "currency", header: "Currency", cell: (c) => c.currency },
              { key: "invoices", header: "Invoices", align: "right", cell: (c) => c._count.invoices },
            ]}
            card={(c) => (
              <>
                <p className="flex items-center justify-between gap-2 font-medium text-ink">
                  <span className="min-w-0 truncate">{c.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">{c.currency}</span>
                </p>
                <p className="mt-0.5 truncate text-sm text-ink-soft">{c.contacts[0]?.email ?? c.email ?? "No contact yet"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {c._count.invoices} {c._count.invoices === 1 ? "invoice" : "invoices"}
                </p>
              </>
            )}
          />
          <Pagination page={page} pages={pages} total={total} noun="clients" hrefFor={(n) => link({ page: String(n) })} />
        </>
      )}
    </>
  );
}
