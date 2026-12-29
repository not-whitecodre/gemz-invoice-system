import Decimal from "decimal.js";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { InvoiceStatusBadge, StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/dal";
import { formatDate, formatMoney } from "@/lib/format";
import { displayStatus } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { publicInvoiceUrl } from "@/lib/app-url";
import { CopyLinkButton } from "../copy-link-button";
import { EmailInvoiceButton } from "../email-dialog";
import { DeleteDraftButton, IssueButton, ReversePaymentButton, RotateLinkButton, SendReminderButton, VoidButton } from "../invoice-actions";
import { METHOD_LABEL, type PaymentMethodKey } from "@/lib/payment-methods";

export const metadata = { title: "Invoice" };
export const instant = false;

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await requireStaff();
  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { client: { include: { contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] } } }, emails: { orderBy: { sentAt: "desc" }, take: 20 }, lines: { orderBy: { position: "asc" } }, payments: { orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], include: { recordedBy: { select: { name: true } } } }, createdBy: { select: { name: true } }, agreement: { select: { id: true, title: true } } },
  });
  if (!invoice) notFound();
  const activity = await prisma.auditLog.findMany({
    where: { entityType: "Invoice", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { actor: { select: { name: true } } },
  });

  const canEdit = canEditBilling(session.user.role);
  const sentOut = invoice.status === "SENT" || invoice.status === "PARTLY_PAID" || invoice.status === "PAID";
  // The client's own contacts, then the client email if it isn't already one of them.
  const recipients = [
    ...invoice.client.contacts.map((c) => ({ email: c.email, name: c.name, primary: c.isPrimary })),
    ...(invoice.client.email && !invoice.client.contacts.some((c) => c.email.toLowerCase() === invoice.client.email!.toLowerCase())
      ? [{ email: invoice.client.email, name: null, primary: invoice.client.contacts.length === 0 }]
      : []),
  ];
  const isDraft = invoice.status === "DRAFT";
  const money = (v: { toString(): string }) => formatMoney(v.toString(), invoice.currency);
  const draftAddress = [invoice.client.addressLine, invoice.client.city, invoice.client.state, invoice.client.country].filter(Boolean).join(", ");
  const billName = isDraft ? invoice.client.legalName || invoice.client.name : invoice.billToName;
  const billAddress = isDraft ? draftAddress : invoice.billToAddress;
  const billTin = isDraft ? invoice.client.tin : invoice.billToTin;

  return (
    <>
      <PageHeader
        title={invoice.number ? `Invoice ${invoice.number}` : "Draft invoice"}
        description={`${invoice.client.name}`}
        actions={
          <>
            <InvoiceStatusBadge status={displayStatus(invoice)} />
            <a href={isDraft ? `/api/invoices/${id}/pdf?preview=1` : `/api/invoices/${id}/pdf`} {...(isDraft ? { target: "_blank", rel: "noopener" } : { download: true })} className={cn(buttonVariants({ variant: "outline" }))}>
              {isDraft ? "Preview PDF" : "Download PDF"}
            </a>
            {!isDraft && <CopyLinkButton url={publicInvoiceUrl(invoice.publicToken)} />}
            {canEdit && !isDraft && invoice.number && <RotateLinkButton invoiceId={id} number={invoice.number} />}
            {canEdit && (invoice.status === "SENT" || invoice.status === "PARTLY_PAID") && invoice.number && <SendReminderButton invoiceId={id} number={invoice.number} recipient={recipients[0]?.email ?? null} />}
            {canEdit && sentOut && <EmailInvoiceButton invoiceId={id} recipients={recipients} />}
            {canEdit && isDraft && (
              <>
                <Link href={`/admin/invoices/${id}/edit`} className={cn(buttonVariants({ variant: "outline" }))}>
                  Edit
                </Link>
                <DeleteDraftButton invoiceId={id} />
                <IssueButton invoiceId={id} clientName={invoice.client.name} total={money(invoice.total)} />
              </>
            )}
            {canEdit && (invoice.status === "SENT" || invoice.status === "PARTLY_PAID") && (
              <Link href={`/admin/invoices/${id}/payment/new`} className={cn(buttonVariants())}>
                Record payment
              </Link>
            )}
            {canEdit && invoice.number && (invoice.status === "SENT" || invoice.status === "PARTLY_PAID") && <VoidButton invoiceId={id} number={invoice.number} />}
          </>
        }
      />

      {invoice.status === "VOID" && (
        <p role="status" className="mb-4 rounded-lg border border-neutral-line bg-neutral-soft px-3 py-2 text-sm text-neutral">
          Voided {invoice.voidedAt ? formatDate(invoice.voidedAt) : ""}. Reason: {invoice.voidReason}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="Items" bodyClassName="p-0">
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-2.5 font-medium">Description</th>
                    <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                    <th className="px-4 py-2.5 text-right font-medium">Unit price</th>
                    <th className="px-4 py-2.5 text-right font-medium">Tax</th>
                    <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.lines.map((l) => (
                    <tr key={l.id} className="border-b border-line last:border-b-0">
                      <td className="px-4 py-2.5 [overflow-wrap:anywhere]">{l.description}</td>
                      <td className="num px-4 py-2.5 text-right whitespace-nowrap">{l.quantity.toString()}</td>
                      <td className="num px-4 py-2.5 text-right whitespace-nowrap">{money(l.unitPrice)}</td>
                      <td className="num px-4 py-2.5 text-right whitespace-nowrap">{l.taxRate.toString()}%</td>
                      <td className="num px-4 py-2.5 text-right whitespace-nowrap">{money(l.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {invoice.lines.map((l) => (
                <li key={l.id} className="p-4 text-sm">
                  <p className="[overflow-wrap:anywhere] font-medium text-ink">{l.description}</p>
                  <p className="num mt-1 flex justify-between gap-2 text-muted-foreground">
                    <span>
                      {l.quantity.toString()} × {money(l.unitPrice)} · tax {l.taxRate.toString()}%
                    </span>
                    <span className="text-ink">{money(l.lineTotal)}</span>
                  </p>
                </li>
              ))}
            </ul>
            <dl className="num ml-auto w-full max-w-xs border-t border-line p-4 text-sm">
              <div className="flex justify-between py-1">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd>{money(invoice.subtotal)}</dd>
              </div>
              <div className="flex justify-between py-1">
                <dt className="text-muted-foreground">Tax</dt>
                <dd>{money(invoice.taxTotal)}</dd>
              </div>
              <div className="flex justify-between border-t border-line py-2 font-heading text-base font-semibold">
                <dt>Total</dt>
                <dd>{money(invoice.total)}</dd>
              </div>
              {invoice.status !== "DRAFT" && invoice.status !== "VOID" && (
                <>
                  <div className="flex justify-between py-1">
                    <dt className="text-muted-foreground">Paid</dt>
                    <dd>{money(invoice.amountPaid)}</dd>
                  </div>
                  <div className="flex justify-between py-1 font-medium">
                    <dt>Balance due</dt>
                    <dd>{formatMoney(new Decimal(invoice.total.toString()).minus(invoice.amountPaid.toString()).toFixed(2), invoice.currency)}</dd>
                  </div>
                </>
              )}
            </dl>
          </Panel>

          {(invoice.notes || invoice.terms) && (
            <Panel title="Notes and terms">
              <KeyValueList
                items={[
                  { label: "Notes", value: invoice.notes && <span className="whitespace-pre-wrap">{invoice.notes}</span> },
                  { label: "Terms", value: invoice.terms && <span className="whitespace-pre-wrap">{invoice.terms}</span> },
                ]}
              />
            </Panel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="Details">
            <KeyValueList
              items={[
                { label: "Client", value: <Link href={`/admin/clients/${invoice.clientId}`} className="text-brand-700 hover:underline dark:text-brand-300">{invoice.client.name}</Link> },
                { label: "Billed to", value: billName },
                { label: "Address", value: billAddress },
                { label: "Client TIN", value: billTin },
                { label: "Issued", value: formatDate(invoice.issueDate) },
                { label: "Due", value: formatDate(invoice.dueDate) },
                { label: "Currency", value: invoice.currency },
                { label: "Exchange rate", value: invoice.exchangeRate && <span className="num">₦{invoice.exchangeRate.toString()} per 1 {invoice.currency}</span> },
                { label: "Agreement", value: invoice.agreement && <Link href={`/admin/agreements/${invoice.agreement.id}`} className="text-brand-700 hover:underline dark:text-brand-300">{invoice.agreement.title}</Link> },
                { label: "Reference", value: invoice.externalReference },
                { label: "Created by", value: invoice.createdBy?.name },
              ]}
            />
          </Panel>
          {!isDraft && invoice.status !== "VOID" && (
            <Panel title="Payments">
              {invoice.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
              ) : (
                <ul className="flex flex-col gap-3 text-sm">
                  {invoice.payments.map((p) => (
                    <li key={p.id} className="border-b border-line pb-3 last:border-b-0 last:pb-0">
                      <p className="flex items-center justify-between gap-2">
                        <span className={cn("num font-medium text-ink", p.reversedAt && "text-muted-foreground line-through")}>{money(p.amount)}</span>
                        {p.reversedAt ? <StatusBadge tone="neutral" strike>Reversed</StatusBadge> : <StatusBadge tone="success">Received</StatusBadge>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(p.paidAt)} · {METHOD_LABEL[p.method as PaymentMethodKey]}
                        {p.reference ? ` · ${p.reference}` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">Recorded by {p.recordedBy?.name ?? "System"}</p>
                      {p.note && <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">{p.note}</p>}
                      {p.reversedAt && <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-danger">Reversed {formatDate(p.reversedAt)}: {p.reversalNote}</p>}
                      {canEdit && !p.reversedAt && (
                        <div className="mt-2">
                          <ReversePaymentButton paymentId={p.id} amount={money(p.amount)} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
          {!isDraft && (
            <Panel title="Emails sent">
              {invoice.emails.length === 0 ? (
                <p className="text-sm text-muted-foreground">Not emailed yet.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {invoice.emails.map((m) => (
                    <li key={m.id} className="border-b border-line pb-2 last:border-b-0 last:pb-0">
                      <p className="flex items-center justify-between gap-2">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{m.kind === "RECEIPT" ? "Receipt to " : m.kind === "REMINDER" ? "Reminder to " : ""}{m.toEmail}</span>
                        <StatusBadge tone={m.delivered ? "success" : "danger"}>{m.delivered ? "Delivered" : "Failed"}</StatusBadge>
                      </p>
                      <p className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(m.sentAt)}</p>
                      {m.error && <p className="mt-0.5 text-xs text-danger">{m.error}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
          <Panel title="Activity">
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {activity.map((a) => (
                  <li key={a.id} className="border-b border-line pb-2 last:border-b-0 last:pb-0">
                    <p className="font-medium text-ink">{a.action}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.actor?.name ?? "System"} · {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(a.createdAt)}
                    </p>
                    {a.detail && <p className="mt-0.5 text-xs [overflow-wrap:anywhere] text-muted-foreground">{a.detail}</p>}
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
