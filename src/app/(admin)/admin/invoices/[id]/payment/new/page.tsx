import Decimal from "decimal.js";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { receiptRecipient } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { PaymentForm } from "../../../payment-form";

export const metadata = { title: "Record payment" };
export const instant = false;

export default async function RecordPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireBillingEditor();
  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: { id: true, number: true, status: true, currency: true, total: true, amountPaid: true, clientId: true, client: { select: { name: true } } } });
  if (!invoice) notFound();
  if (invoice.status !== "SENT" && invoice.status !== "PARTLY_PAID") redirect(`/admin/invoices/${id}`);
  const balance = new Decimal(invoice.total.toString()).minus(invoice.amountPaid.toString()).toFixed(2);
  const to = await receiptRecipient(invoice.clientId);

  return (
    <>
      <PageHeader title={`Record payment for ${invoice.number}`} description={`${invoice.client.name}. Balance due ${formatMoney(balance, invoice.currency)}.`} />
      <PaymentForm invoiceId={id} currency={invoice.currency} balance={balance} today={todayIso()} receiptTo={to ? (to.name ? `${to.name} (${to.email})` : to.email) : null} />
    </>
  );
}
