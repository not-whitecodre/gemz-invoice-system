import Link from "next/link";
import { Plus } from "lucide-react";
import { connection } from "next/server";
import { DataList } from "@/components/data/data-list";
import { FilterBar } from "@/components/data/filter-bar";
import { Pagination } from "@/components/data/pagination";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import type { Prisma } from "@/generated/prisma/client";
import { requireStaff } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { getSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export const metadata = { title: "Products" };
export const instant = false;

const PAGE_SIZE = 20;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; inactive?: string; page?: string }> }) {
  await connection();
  const session = await requireStaff();
  const { q = "", inactive, page: pageParam } = await searchParams;
  const search = q.trim().slice(0, 100);
  const showInactive = inactive === "1";
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const where: Prisma.ProductWhereInput = {
    isActive: !showInactive,
    ...(search && { OR: [{ name: { contains: search, mode: "insensitive" } }, { description: { contains: search, mode: "insensitive" } }] }),
  };
  const [total, products, settings] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, orderBy: { name: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    getSettings(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const canEdit = canEditBilling(session.user.role);
  const taxOf = (p: { taxRate: { toString(): string } | null }) => (p.taxRate === null ? `Default (${settings.defaultTaxRate.toString()}%)` : `${p.taxRate.toString()}%`);

  const link = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { q: search || undefined, inactive: showInactive ? "1" : undefined, page: undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const qs = params.toString();
    return `/admin/products${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Products"
        description="What Gemz sells. Prices here are copied onto invoice lines."
        actions={
          canEdit && (
            <Link href="/admin/products/new" className={cn(buttonVariants())}>
              <Plus aria-hidden /> Add product
            </Link>
          )
        }
      />

      <FilterBar action="/admin/products" q={search} placeholder="Search products" hidden={showInactive ? { inactive: "1" } : undefined}>
        <Link href={link({ inactive: showInactive ? undefined : "1", page: undefined })} className={cn(buttonVariants({ variant: "ghost" }))}>
          {showInactive ? "Show active" : "Show inactive"}
        </Link>
      </FilterBar>

      {products.length === 0 ? (
        <EmptyState
          title={search ? "No products match that search" : showInactive ? "No inactive products" : "No products yet"}
          description={search ? "Try a different name." : showInactive ? undefined : "Add what Gemz sells, then use it on agreements and invoices."}
          action={!search && !showInactive && canEdit ? <Link href="/admin/products/new" className={cn(buttonVariants({ size: "sm" }))}>Add product</Link> : undefined}
        />
      ) : (
        <>
          <DataList
            rows={products}
            rowKey={(p) => p.id}
            href={(p) => `/admin/products/${p.id}`}
            columns={[
              { key: "name", header: "Product", cell: (p) => p.name },
              { key: "tax", header: "Tax", cell: (p) => taxOf(p) },
              { key: "status", header: "Status", cell: (p) => (p.isActive ? "Active" : <StatusBadge tone="neutral">Inactive</StatusBadge>) },
              { key: "price", header: "Unit price", align: "right", cell: (p) => formatMoney(p.unitPrice.toString(), p.currency) },
            ]}
            card={(p) => (
              <>
                <p className="flex items-start justify-between gap-2 font-medium text-ink">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{p.name}</span>
                  <span className="num shrink-0">{formatMoney(p.unitPrice.toString(), p.currency)}</span>
                </p>
                <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Tax {taxOf(p)}</span>
                  {!p.isActive && <StatusBadge tone="neutral">Inactive</StatusBadge>}
                </p>
              </>
            )}
          />
          <Pagination page={page} pages={pages} total={total} noun="products" hrefFor={(n) => link({ page: String(n) })} />
        </>
      )}
    </>
  );
}
