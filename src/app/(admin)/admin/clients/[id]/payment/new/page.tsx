import Decimal from "decimal.js";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { receiptRecipient } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { ClientPaymentForm } from "../../../../client-payment-form";

export const metadata = { title: "Record payment" };
export const instant = false;

export default async function ClientPaymentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ currency?: string }> }) {
  await connection();
  await requireBillingEditor();
  const { id } = await params;
  const { currency: wanted } = await searchParams;
  const client = await prisma.client.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!client) notFound();
  const open = await prisma.invoice.findMany({
    where: { clientId: id, status: { in: ["SENT", "PARTLY_PAID"] } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    select: { id: true, number: true, currency: true, total: true, amountPaid: true, dueDate: true },
  });
  if (open.length === 0) redirect(`/admin/clients/${id}`);

  // Totals never mix currencies, so one payment covers invoices in one currency only.
  const currencies = [...new Set(open.map((i) => i.currency))];
  const currency = wanted && currencies.includes(wanted) ? wanted : currencies[0];
  const invoices = open
    .filter((i) => i.currency === currency)
    .map((i) => ({ id: i.id, number: i.number ?? "", due: formatDate(i.dueDate), balance: new Decimal(i.total.toString()).minus(i.amountPaid.toString()).toFixed(2) }));
  const to = await receiptRecipient(id);

  return (
    <>
      <PageHeader title="Record payment" description={`${client.name}. One payment can cover several invoices.`} />
      {currencies.length > 1 && (
        <nav aria-label="Currency" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Pay invoices in:</span>
          {currencies.map((c) => (
            <Link key={c} href={`/admin/clients/${id}/payment/new?currency=${c}`} className={cn(buttonVariants({ variant: c === currency ? "default" : "outline", size: "sm" }))}>
              {c}
            </Link>
          ))}
        </nav>
      )}
      <ClientPaymentForm key={currency} clientId={id} currency={currency} invoices={invoices} today={todayIso()} receiptTo={to ? (to.name ? `${to.name} (${to.email})` : to.email) : null} />
    </>
  );
}
