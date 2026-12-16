import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { AgreementStatusBadge, InvoiceStatusBadge, StatusBadge } from "@/components/status-badge";
import { CYCLE_LABEL, netAmount, type Cycle } from "@/lib/agreements";
import { buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { displayStatus } from "@/lib/invoices";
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
  const invoices = await prisma.invoice.findMany({ where: { clientId: id }, orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }], take: 10 });
  const agreements = await prisma.agreement.findMany({ where: { clientId: id }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { product: { select: { name: true } } } });
  const openCount = await prisma.invoice.count({ where: { clientId: id, status: { in: ["SENT", "PARTLY_PAID"] } } });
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
            {canEdit && openCount > 0 && (
              <Link href={`/admin/clients/${client.id}/payment/new`} className={cn(buttonVariants())}>
                Record payment
              </Link>
            )}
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
          <Panel
            title="Agreements"
            action={
              canEdit && !client.isArchived ? (
                <Link href={`/admin/agreements/new?client=${client.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                  New agreement
                </Link>
              ) : undefined
            }
          >
            {agreements.length === 0 ? (
              <EmptyState title="No agreements yet" description="An agreement describes how this client pays for a product." />
            ) : (
              <ul className="divide-y divide-line">
                {agreements.map((a) => (
                  <li key={a.id}>
                    <Link href={`/admin/agreements/${a.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                      <span className="min-w-0 font-medium text-brand-700 [overflow-wrap:anywhere] dark:text-brand-300">{a.title}</span>
                      <span className="text-xs text-muted-foreground">{a.product.name} · {CYCLE_LABEL[a.cycle as Cycle]}</span>
                      <AgreementStatusBadge status={a.status} />
                      <span className="num ml-auto">{formatMoney(netAmount(a.amount.toString(), a.discountType, a.discountValue?.toString() ?? "").toFixed(2), a.currency)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel
            title="Invoices"
            action={
              canEdit && !client.isArchived ? (
                <Link href={`/admin/invoices/new?client=${client.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                  New invoice
                </Link>
              ) : undefined
            }
          >
            {invoices.length === 0 ? (
              <EmptyState title="No invoices yet" description="Invoices for this client will be listed here." />
            ) : (
              <ul className="divide-y divide-line">
                {invoices.map((i) => (
                  <li key={i.id}>
                    <Link href={`/admin/invoices/${i.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                      <span className="font-medium text-brand-700 dark:text-brand-300">{i.number ?? "Draft"}</span>
                      <span className="text-xs text-muted-foreground">due {formatDate(i.dueDate)}</span>
                      <InvoiceStatusBadge status={displayStatus(i)} />
                      <span className="num ml-auto">{formatMoney(i.total.toString(), i.currency)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
