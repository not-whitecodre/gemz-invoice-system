import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { appUrl } from "@/lib/app-url";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { ROLE_LABEL } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { StaffControls } from "./staff-controls";

export const metadata = { title: "Staff member" };
export const instant = false;

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await requireAdmin();
  const { id } = await params;
  const person = await prisma.staffUser.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, isActive: true, mustChangePassword: true, createdAt: true },
  });
  if (!person) notFound();
  const isSelf = person.id === session.user.id;

  return (
    <>
      <PageHeader
        title={person.name}
        actions={
          <>
            {!person.isActive ? <StatusBadge tone="neutral">Inactive</StatusBadge> : person.mustChangePassword ? <StatusBadge tone="warning">Not signed in yet</StatusBadge> : <StatusBadge tone="success">Active</StatusBadge>}
            <Link href={`/admin/audit?by=${person.id}`} className={cn(buttonVariants({ variant: "outline" }))}>
              Their activity
            </Link>
          </>
        }
      />
      <div className="flex max-w-xl flex-col gap-4">
        <Panel title="Details">
          <KeyValueList
            items={[
              { label: "Email", value: person.email },
              { label: "Role", value: ROLE_LABEL[person.role] },
              { label: "Added", value: person.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) },
            ]}
          />
        </Panel>
        {isSelf ? (
          <Panel title="Your own account">
            <p className="text-sm text-muted-foreground">
              You can&apos;t change your own role or deactivate yourself, so the team can never be left without an Admin. Change your password from{" "}
              <Link href="/admin/account" className="underline">My account</Link>.
            </p>
          </Panel>
        ) : (
          <StaffControls id={person.id} name={person.name} email={person.email} role={person.role} active={person.isActive} loginUrl={`${appUrl()}/login`} />
        )}
      </div>
    </>
  );
}
