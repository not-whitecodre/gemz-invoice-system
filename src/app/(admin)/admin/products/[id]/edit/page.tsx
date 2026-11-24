import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { ProductForm } from "../../product-form";

export const metadata = { title: "Edit product" };
export const instant = false;

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireBillingEditor();
  const { id } = await params;
  const [product, settings] = await Promise.all([prisma.product.findUnique({ where: { id } }), getSettings()]);
  if (!product) notFound();

  return (
    <>
      <PageHeader title={`Edit ${product.name}`} description="Changes apply to new invoice lines. Invoices already created keep the price they were created with." />
      <ProductForm
        productId={product.id}
        defaultTaxRate={settings.defaultTaxRate.toString()}
        initial={{
          name: product.name,
          description: product.description ?? "",
          unitPrice: product.unitPrice.toString(),
          currency: product.currency,
          taxRate: product.taxRate?.toString() ?? "",
        }}
      />
    </>
  );
}
