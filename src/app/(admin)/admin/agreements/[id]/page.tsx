import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { AgreementStatusBadge, InvoiceStatusBadge, StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { CYCLE_LABEL, discountAmount, netAmount, type Cycle } from "@/lib/agreements";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { displayStatus } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { BillNowButton } from "../bill-buttons";
import { AgreementStatusButtons } from "../status-buttons";

export const metadata = { title: "Agreement" };
export const instant = false;

export default async function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await requireStaff();
  const { id } = await params;
  const a = await prisma.agreement.findUnique({
    where: { id },
    include: {
      client: { select: { id: true, name: true } },
      product: { select: { name: true } },
      milestones: { orderBy: { position: "asc" }, include: { invoice: { select: { id: true, number: true } } } },
      invoices: { orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }], take: 24 },
    },
  });
  if (!a) notFound();
  const activity = await prisma.auditLog.findMany({ where: { entityType: "Agreement", entityId: id }, orderBy: { createdAt: "desc" }, take: 30, include: { actor: { select: { name: true } } } });
  const canEdit = canEditBilling(session.user.role);
  const money = (v: { toString(): string }) => formatMoney(v.toString(), a.currency);
  const discountText =
    a.discountType === "PERCENT" ? `${a.discountValue?.toString()}% off (${money(discountAmount(a.amount.toString(), a.discountType, a.discountValue?.toString() ?? ""))})` : a.discountType === "FIXED" ? `${money(a.discountValue ?? 0)} off` : null;
  const net = netAmount(a.amount.toString(), a.discountType, a.discountValue?.toString() ?? "");
  const oneOff = a.cycle === "ONE_OFF";

  return (
    <>
      <PageHeader
        title={a.title}
        description={`${a.client.name} · ${a.product.name}`}
        actions={
          <>
            <AgreementStatusBadge status={a.status} />
            {canEdit && a.status !== "ENDED" && (
              <>
                <Link href={`/admin/agreements/${id}/edit`} className={cn(buttonVariants({ variant: "outline" }))}>
                  Edit
                </Link>
                {a.status === "ACTIVE" && a.nextBillingDate && <BillNowButton id={id} autoSend={a.autoSend && a.currency === "NGN"} nextDate={formatDate(a.nextBillingDate)} />}
                <AgreementStatusButtons id={id} status={a.status} title={a.title} />
              </>
            )}
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="Terms">
            <KeyValueList
              items={[
                { label: "Client", value: <Link href={`/admin/clients/${a.client.id}`} className="text-brand-700 hover:underline dark:text-brand-300">{a.client.name}</Link> },
                { label: "Product", value: a.product.name },
                { label: "Billed", value: CYCLE_LABEL[a.cycle as Cycle] },
                { label: oneOff ? "Agreed amount" : "Amount", value: <span className="num">{money(a.amount)}</span> },
                { label: "Discount", value: discountText && <span className="num">{discountText}</span> },
                { label: oneOff ? "Total after discount" : "Each invoice", value: <span className="num font-medium">{money(net.toFixed(2))}</span> },
                { label: oneOff ? "First bill date" : "Starts", value: formatDate(a.startDate) },
                { label: "Ends", value: a.endDate && formatDate(a.endDate) },
                { label: "Next bill", value: a.status === "ENDED" ? null : a.nextBillingDate ? formatDate(a.nextBillingDate) : "Nothing left to bill" },
                { label: "Sending", value: a.autoSend ? "Sent to the client automatically" : "Kept as a draft for review" },
                { label: "Notes", value: a.notes && <span className="whitespace-pre-wrap">{a.notes}</span> },
              ]}
            />
          </Panel>

          {a.milestones.length > 0 && (
            <Panel title="Stages" bodyClassName="p-0">
              <ul className="divide-y divide-line">
                {a.milestones.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-ink [overflow-wrap:anywhere]">{m.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.percent ? `${m.percent.toString()}%` : "Fixed"} · bill on {formatDate(m.billingDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {m.invoice ? (
                        <Link href={`/admin/invoices/${m.invoice.id}`} className="text-xs text-brand-700 hover:underline dark:text-brand-300">
                          {m.invoice.number ?? "Draft"}
                        </Link>
                      ) : (
                        <StatusBadge tone="neutral">Not billed</StatusBadge>
                      )}
                      <span className="num font-medium">{money(m.amount)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Invoices raised">
            {a.invoices.length === 0 ? (
              <p className="text-sm text-muted-foreground">None yet. Invoices raised from this agreement are listed here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {a.invoices.map((i) => (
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

        <Panel title="Activity">
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {activity.map((x) => (
                <li key={x.id} className="border-b border-line pb-2 last:border-b-0 last:pb-0">
                  <p className="font-medium text-ink">{x.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {x.actor?.name ?? "System"} · {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(x.createdAt)}
                  </p>
                  {x.detail && <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">{x.detail}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
