import Link from "next/link";
import { connection } from "next/server";
import { FilterBar } from "@/components/data/filter-bar";
import { Pagination } from "@/components/data/pagination";
import { EmptyState } from "@/components/empty-state";
import { DateField } from "@/components/inputs/date-field";
import { NativeSelect } from "@/components/native-select";
import { PageHeader } from "@/components/page-header";
import type { Prisma } from "@/generated/prisma/client";
import { requireStaff } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Audit log" };
export const instant = false;

const PAGE_SIZE = 30;
// Lagos is UTC+1 all year, so a calendar day there is a fixed window in UTC.
const dayStart = (iso: string) => new Date(`${iso}T00:00:00+01:00`);
const dayEnd = (iso: string) => new Date(`${iso}T23:59:59.999+01:00`);
const isDay = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : undefined);
const when = (d: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(d);

const TYPES = [
  { key: "Invoice", label: "Invoices and payments", path: "invoices" },
  { key: "Agreement", label: "Agreements", path: "agreements" },
  { key: "Client", label: "Clients", path: "clients" },
  { key: "Product", label: "Products", path: "products" },
  { key: "Setting", label: "Company details", path: null },
  { key: "MailSettings", label: "Email sender", path: null },
] as const;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; by?: string; from?: string; to?: string; page?: string }> }) {
  await connection();
  await requireStaff();
  const sp = await searchParams;
  const search = (sp.q ?? "").trim().slice(0, 100);
  const type = TYPES.find((t) => t.key === sp.type)?.key;
  const by = sp.by?.slice(0, 40) || undefined;
  const from = isDay(sp.from);
  const to = isDay(sp.to);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const where: Prisma.AuditLogWhereInput = {
    ...(type && { entityType: type }),
    ...(by && { actorId: by === "system" ? null : by }),
    ...((from || to) && { createdAt: { ...(from && { gte: dayStart(from) }), ...(to && { lte: dayEnd(to) }) } }),
    ...(search && { OR: [{ action: { contains: search, mode: "insensitive" } }, { detail: { contains: search, mode: "insensitive" } }] }),
  };
  const [total, rows, staff] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { actor: { select: { name: true } } } }),
    prisma.staffUser.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  // Name what each row is about, in three batched lookups rather than one per row.
  const idsOf = (t: string) => [...new Set(rows.filter((r) => r.entityType === t && r.entityId).map((r) => r.entityId!))];
  const [invoices, agreements, clients, products] = await Promise.all([
    prisma.invoice.findMany({ where: { id: { in: idsOf("Invoice") } }, select: { id: true, number: true } }),
    prisma.agreement.findMany({ where: { id: { in: idsOf("Agreement") } }, select: { id: true, title: true } }),
    prisma.client.findMany({ where: { id: { in: idsOf("Client") } }, select: { id: true, name: true } }),
    prisma.product.findMany({ where: { id: { in: idsOf("Product") } }, select: { id: true, name: true } }),
  ]);
  const names = new Map<string, string>([
    ...invoices.map((x) => [x.id, x.number ? `Invoice ${x.number}` : "Draft invoice"] as const),
    ...agreements.map((x) => [x.id, `Agreement: ${x.title}`] as const),
    ...clients.map((x) => [x.id, `Client: ${x.name}`] as const),
    ...products.map((x) => [x.id, `Product: ${x.name}`] as const),
  ]);
  const about = (r: (typeof rows)[number]) => {
    const t = TYPES.find((x) => x.key === r.entityType);
    const label = (r.entityId && names.get(r.entityId)) || t?.label || r.entityType;
    return t?.path && r.entityId && names.has(r.entityId) ? <Link href={`/admin/${t.path}/${r.entityId}`} className="text-brand-700 hover:underline dark:text-brand-300">{label}</Link> : <span>{label}{r.entityId && !names.has(r.entityId) && t?.path ? " (removed)" : ""}</span>;
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = !!(search || type || by || from || to);
  const link = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: search || undefined, type, by, from, to, page: undefined, ...over })) if (v) params.set(k, v);
    const qs = params.toString();
    return `/admin/audit${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Audit log" description="Who did what, and when: every invoice created, sent, changed or voided, and every payment recorded or reversed. Read-only." />
      <FilterBar action="/admin/audit" q={search} placeholder="Search what was done">
        <NativeSelect name="type" aria-label="What it is about" defaultValue={type ?? ""} className="w-auto min-w-0 max-w-full flex-1 basis-40 sm:flex-none">
          <option value="">Everything</option>
          {TYPES.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="by" aria-label="Done by" defaultValue={by ?? ""} className="w-auto min-w-0 max-w-full flex-1 basis-40 sm:flex-none">
          <option value="">Anyone</option>
          <option value="system">The system (scheduled jobs)</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
        <DateField name="from" aria-label="From" defaultValue={from ?? ""} className="w-auto" />
        <DateField name="to" aria-label="To" defaultValue={to ?? ""} className="w-auto" />
      </FilterBar>

      {rows.length === 0 ? (
        <EmptyState title={filtered ? "Nothing matches" : "Nothing recorded yet"} description={filtered ? "Try a different search or filter." : "Actions are listed here as they happen."} />
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => (
              <li key={r.id} className="rounded-lg border border-line bg-paper p-3 text-sm">
                <p className="font-medium text-ink">{r.action}</p>
                <p className="mt-0.5 text-xs [overflow-wrap:anywhere]">{about(r)}</p>
                {r.detail && <p className="mt-1 text-xs [overflow-wrap:anywhere] text-muted-foreground">{r.detail}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{r.actor?.name ?? "System"} · {when(r.createdAt)}</p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-hidden rounded-lg border border-line bg-paper md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-4 py-2.5 font-medium">When</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Who</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">What</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">About</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line align-top last:border-b-0">
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{when(r.createdAt)}</td>
                    <td className="px-4 py-2.5">{r.actor?.name ?? "System"}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink">{r.action}</p>
                      {r.detail && <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">{r.detail}</p>}
                    </td>
                    <td className="px-4 py-2.5 [overflow-wrap:anywhere]">{about(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={pages} total={total} noun="entries" hrefFor={(n) => link({ page: String(n) })} />
        </>
      )}
    </>
  );
}
