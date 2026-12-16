import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/brand-mark";
import { InvoiceStatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { loadInvoiceByToken } from "@/lib/invoice-document";
import { cn } from "@/lib/utils";

export const metadata = { title: "Invoice", robots: { index: false, follow: false } };
export const instant = false;

// The page a client opens from the emailed link. No sign-in: the random token in the address is the key.
export default async function PublicInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const doc = await loadInvoiceByToken(token);
  if (!doc) notFound();
  const overdue = (doc.status === "SENT" || doc.status === "PARTLY_PAID") && doc.dueIso < new Date().toISOString().slice(0, 10);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <a href={`/i/${token}/pdf`} download className={cn(buttonVariants())}>
          Download PDF
        </a>
      </div>

      <article className="rounded-lg border border-line bg-paper">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-surface p-4 sm:p-6">
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-semibold text-ink">Invoice {doc.number}</h1>
            <p className="mt-1 text-sm text-muted-foreground">From {doc.seller.tradingName}</p>
          </div>
          <InvoiceStatusBadge status={overdue ? "OVERDUE" : doc.status} />
        </header>

        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <div className="text-sm">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Billed to</p>
            <p className="mt-1 font-medium [overflow-wrap:anywhere] text-ink">{doc.billTo.name}</p>
            {doc.billTo.address && <p className="[overflow-wrap:anywhere]">{doc.billTo.address}</p>}
            {doc.billTo.tin && <p>TIN: {doc.billTo.tin}</p>}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Issued</dt>
            <dd>{doc.issueDate}</dd>
            <dt className="text-muted-foreground">Due</dt>
            <dd>{doc.dueDate}</dd>
            {doc.externalReference && (
              <>
                <dt className="text-muted-foreground">Reference</dt>
                <dd className="[overflow-wrap:anywhere]">{doc.externalReference}</dd>
              </>
            )}
          </dl>
        </div>

        {doc.status === "VOID" && (
          <p role="status" className="mx-4 mb-4 rounded-lg border border-neutral-line bg-neutral-soft px-3 py-2 text-sm text-neutral sm:mx-6">
            This invoice was voided and no payment is needed.
          </p>
        )}

        <ul className="divide-y divide-line border-t border-line">
          {doc.lines.map((l) => (
            <li key={l.id} className="px-4 py-3 text-sm sm:px-6">
              <p className="[overflow-wrap:anywhere] font-medium text-ink">{l.description}</p>
              <p className="num mt-1 flex justify-between gap-3 text-muted-foreground">
                <span>
                  {l.quantity} × {l.unitPrice} · tax {l.taxRate}%
                </span>
                <span className="text-ink">{l.amount}</span>
              </p>
            </li>
          ))}
        </ul>

        <dl className="num ml-auto w-full max-w-xs border-t border-line p-4 text-sm sm:p-6">
          <div className="flex justify-between py-1">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd>{doc.totals.subtotal}</dd>
          </div>
          <div className="flex justify-between py-1">
            <dt className="text-muted-foreground">Tax</dt>
            <dd>{doc.totals.tax}</dd>
          </div>
          <div className="flex justify-between border-t border-line py-2 font-heading text-base font-semibold">
            <dt>Total</dt>
            <dd>{doc.totals.total}</dd>
          </div>
          {doc.status !== "VOID" && (
            <>
              <div className="flex justify-between py-1">
                <dt className="text-muted-foreground">Paid</dt>
                <dd>{doc.totals.paid}</dd>
              </div>
              <div className="flex justify-between py-1 font-medium">
                <dt>Balance due</dt>
                <dd>{doc.totals.balance}</dd>
              </div>
            </>
          )}
        </dl>

        {doc.bankDetails && doc.status !== "VOID" && doc.status !== "PAID" && (
          <section className="border-t border-line p-4 text-sm sm:p-6">
            <h2 className="font-heading text-[0.95rem] font-medium text-ink">How to pay</h2>
            <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{doc.bankDetails}</p>
          </section>
        )}
        {(doc.notes || doc.terms) && (
          <section className="border-t border-line p-4 text-sm sm:p-6">
            {doc.notes && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{doc.notes}</p>}
            {doc.terms && <p className="mt-2 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{doc.terms}</p>}
          </section>
        )}
      </article>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        {doc.footerNote} Questions? Email {doc.seller.email}.
      </p>
    </main>
  );
}
