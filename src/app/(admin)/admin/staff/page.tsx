import Link from "next/link";
import { Plus } from "lucide-react";
import { connection } from "next/server";
import { DataList } from "@/components/data/data-list";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { ROLE_LABEL } from "@/lib/roles";
import { cn } from "@/lib/utils";

export const metadata = { title: "Staff" };
export const instant = false;

function StateBadge({ active, pending }: { active: boolean; pending: boolean }) {
  if (!active) return <StatusBadge tone="neutral">Inactive</StatusBadge>;
  if (pending) return <StatusBadge tone="warning">Not signed in yet</StatusBadge>;
  return <StatusBadge tone="success">Active</StatusBadge>;
}

export default async function StaffPage() {
  await connection();
  const session = await requireAdmin();
  // A handful of people, not thousands: no paging, but capped so it can never grow without limit.
  const people = await prisma.staffUser.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    take: 200,
    select: { id: true, name: true, email: true, role: true, isActive: true, mustChangePassword: true },
  });

  return (
    <>
      <PageHeader
        title="Staff"
        description="Who can sign in, and what they can do."
        actions={
          <Link href="/admin/staff/new" className={cn(buttonVariants())}>
            <Plus aria-hidden /> Add person
          </Link>
        }
      />
      <DataList
        rows={people}
        rowKey={(p) => p.id}
        href={(p) => `/admin/staff/${p.id}`}
        columns={[
          { key: "name", header: "Name", cell: (p) => <>{p.name}{p.id === session.user.id && <span className="text-muted-foreground"> (you)</span>}</> },
          { key: "email", header: "Email", cell: (p) => p.email },
          { key: "role", header: "Role", cell: (p) => ROLE_LABEL[p.role] },
          { key: "state", header: "Status", cell: (p) => <StateBadge active={p.isActive} pending={p.mustChangePassword} /> },
        ]}
        card={(p) => (
          <>
            <p className="flex items-start justify-between gap-2 font-medium text-ink">
              <span className="min-w-0 [overflow-wrap:anywhere]">{p.name}{p.id === session.user.id && <span className="font-normal text-muted-foreground"> (you)</span>}</span>
              <span className="shrink-0 text-sm font-normal text-muted-foreground">{ROLE_LABEL[p.role]}</span>
            </p>
            <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="min-w-0 [overflow-wrap:anywhere]">{p.email}</span>
              <StateBadge active={p.isActive} pending={p.mustChangePassword} />
            </p>
          </>
        )}
      />
    </>
  );
}
