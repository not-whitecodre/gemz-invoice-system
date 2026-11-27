import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso, toIso } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { loadFormOptions } from "../../form-options";
import { InvoiceForm } from "../../invoice-form";

export const metadata = { title: "Edit draft" };
export const instant = false;

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireBillingEditor();
  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { lines: { orderBy: { position: "asc" } } } });
  if (!invoice) notFound();
  if (invoice.status !== "DRAFT") redirect(`/admin/invoices/${id}`);
  const opts = await loadFormOptions();
  // A draft may point at a client archived since; keep them selectable so the draft can still be read.
  if (!opts.clients.some((c) => c.id === invoice.clientId)) {
    const c = await prisma.client.findUnique({ where: { id: invoice.clientId }, select: { id: true, name: true, currency: true } });
    if (c) opts.clients.unshift(c);
  }
  return (
    <>
      <PageHeader title="Edit draft invoice" />
      <InvoiceForm
        {...opts}
        invoiceId={id}
        today={todayIso()}
        initial={{
          clientId: invoice.clientId,
          currency: invoice.currency,
          issueDate: toIso(invoice.issueDate),
          dueDate: toIso(invoice.dueDate),
          exchangeRate: invoice.exchangeRate?.toString() ?? "",
          externalReference: invoice.externalReference ?? "",
          notes: invoice.notes ?? "",
          terms: invoice.terms ?? "",
          lines: invoice.lines.map((l) => ({
            productId: l.productId ?? undefined,
            description: l.description,
            quantity: l.quantity.toString(),
            unitPrice: l.unitPrice.toString(),
            taxRate: l.taxRate.toString(),
          })),
        }}
      />
    </>
  );
}
