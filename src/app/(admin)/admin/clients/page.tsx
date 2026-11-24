import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { connection } from "next/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

      <form action="/admin/clients" className="mb-4 flex flex-wrap items-center gap-2">
        {showArchived && <input type="hidden" name="archived" value="1" />}
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={search} placeholder="Search by client or contact" aria-label="Search clients" className="pl-8" maxLength={100} />
        </div>
        <Button type="submit" variant="outline">Search</Button>
        <Link href={link({ archived: showArchived ? undefined : "1", page: undefined })} className={cn(buttonVariants({ variant: "ghost" }))}>
          {showArchived ? "Show active" : "Show archived"}
        </Link>
      </form>

      {clients.length === 0 ? (
        <EmptyState
          title={search ? "No clients match that search" : showArchived ? "No archived clients" : "No clients yet"}
          description={search ? "Try a different name or email." : showArchived ? undefined : "Add the first company Gemz bills."}
          action={!search && !showArchived && canEdit ? <Link href="/admin/clients/new" className={cn(buttonVariants({ size: "sm" }))}>Add client</Link> : undefined}
        />
      ) : (
        <>
          {/* Phones: one card per client. Wider screens: a table. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {clients.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/clients/${c.id}`} className="block rounded-lg border border-line bg-paper p-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <p className="flex items-center justify-between gap-2 font-medium text-ink">
                    <span className="min-w-0 truncate">{c.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">{c.currency}</span>
                  </p>
                  <p className="mt-0.5 truncate text-sm text-ink-soft">{c.contacts[0]?.email ?? c.email ?? "No contact yet"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{c._count.invoices} {c._count.invoices === 1 ? "invoice" : "invoices"}</p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-paper md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th className="px-4 py-2.5 font-medium">Client</th>
                  <th className="px-4 py-2.5 font-medium">Primary contact</th>
                  <th className="px-4 py-2.5 font-medium">Currency</th>
                  <th className="px-4 py-2.5 text-right font-medium">Invoices</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-b-0 hover:bg-surface">
                    <td className="px-4 py-2.5">
                      <Link href={`/admin/clients/${c.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                        {c.name}
                      </Link>
                      {c.isArchived && <span className="ml-2"><StatusBadge tone="neutral">Archived</StatusBadge></span>}
                    </td>
                    <td className="px-4 py-2.5 text-ink-soft">{c.contacts[0] ? `${c.contacts[0].name} · ${c.contacts[0].email}` : c.email ?? "—"}</td>
                    <td className="px-4 py-2.5">{c.currency}</td>
                    <td className="num px-4 py-2.5 text-right">{c._count.invoices}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-2 text-sm">
              {page > 1 ? <Link href={link({ page: String(page - 1) })} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Previous</Link> : <span />}
              <span className="text-muted-foreground">Page {page} of {pages} · {total} clients</span>
              {page < pages ? <Link href={link({ page: String(page + 1) })} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Next</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </>
  );
}
