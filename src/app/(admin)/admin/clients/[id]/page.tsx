import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { ArchiveButton } from "../archive-button";
import { ContactsPanel } from "../contacts-panel";

export const instant = false;

export async function generateMetadata() {
  return { title: "Client" };
}

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await requireStaff();
  const { id } = await params;
  const client = await prisma.client.findUnique({
    where: { id },
    include: { contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] } },
  });
  if (!client) notFound();
  const canEdit = canEditBilling(session.user.role);
  const place = [client.addressLine, client.city, client.state, client.country].filter(Boolean).join(", ");

  return (
    <>
      <PageHeader
        title={client.name}
        description={client.legalName && client.legalName !== client.name ? client.legalName : undefined}
        actions={
          <>
            {client.isArchived && <StatusBadge tone="neutral">Archived</StatusBadge>}
            {canEdit && (
              <>
                <Link href={`/admin/clients/${client.id}/edit`} className={cn(buttonVariants({ variant: "outline" }))}>
                  Edit
                </Link>
                <ArchiveButton clientId={client.id} name={client.name} archived={client.isArchived} />
              </>
            )}
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title="Details">
          <KeyValueList
            items={[
              { label: "TIN", value: client.tin },
              { label: "Email", value: client.email },
              { label: "Phone", value: client.phone },
              { label: "Address", value: place },
              { label: "Default currency", value: client.currency },
              { label: "Notes", value: client.notes && <span className="whitespace-pre-wrap">{client.notes}</span> },
            ]}
          />
        </Panel>
        <div className="flex min-w-0 flex-col gap-4">
          <ContactsPanel
            clientId={client.id}
            canEdit={canEdit}
            contacts={client.contacts.map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, role: c.role, isPrimary: c.isPrimary }))}
          />
          <Panel title="Invoices">
            <EmptyState title="No invoices yet" description="Invoices for this client will be listed here." />
          </Panel>
        </div>
      </div>
    </>
  );
}
