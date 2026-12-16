import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso, toIso } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { AgreementForm } from "../../agreement-form";
import { loadAgreementOptions } from "../../options";

export const metadata = { title: "Edit agreement" };
export const instant = false;

export default async function EditAgreementPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireBillingEditor();
  const { id } = await params;
  const a = await prisma.agreement.findUnique({ where: { id }, include: { milestones: { orderBy: { position: "asc" } }, _count: { select: { invoices: true } } } });
  if (!a) notFound();
  if (a.status === "ENDED") redirect(`/admin/agreements/${id}`);
  const opts = await loadAgreementOptions();
  // The client and product may have been archived since; keep them selectable so the agreement can still be read.
  if (!opts.clients.some((c) => c.id === a.clientId)) {
    const c = await prisma.client.findUnique({ where: { id: a.clientId }, select: { id: true, name: true, currency: true } });
    if (c) opts.clients.unshift(c);
  }
  if (!opts.products.some((p) => p.id === a.productId)) {
    const p = await prisma.product.findUnique({ where: { id: a.productId }, select: { id: true, name: true, unitPrice: true, currency: true } });
    if (p) opts.products.unshift({ id: p.id, name: p.name, unitPrice: p.unitPrice.toString(), currency: p.currency });
  }
  return (
    <>
      <PageHeader title="Edit agreement" description={a.title} />
      <AgreementForm
        {...opts}
        agreementId={id}
        today={todayIso()}
        identityLocked={a._count.invoices > 0}
        stagesLocked={a.milestones.some((m) => m.invoiceId)}
        initial={{
          clientId: a.clientId,
          productId: a.productId,
          title: a.title,
          amount: a.amount.toFixed(2),
          currency: a.currency,
          cycle: a.cycle,
          startDate: toIso(a.startDate),
          endDate: a.endDate ? toIso(a.endDate) : "",
          discountType: a.discountType,
          discountValue: a.discountValue?.toFixed(2) ?? "",
          autoSend: a.autoSend,
          notes: a.notes ?? "",
          milestones: a.milestones.map((m) => ({ label: m.label, kind: m.percent ? "PERCENT" : "FIXED", value: (m.percent ?? m.fixedAmount)!.toString(), billingDate: toIso(m.billingDate) })),
        }}
      />
    </>
  );
}
