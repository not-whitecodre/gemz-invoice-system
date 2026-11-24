import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireStaff } from "@/lib/dal";
import { formatMoney } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";
import { getSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { ActiveButton } from "../active-button";

export const metadata = { title: "Product" };
export const instant = false;

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const session = await requireStaff();
  const { id } = await params;
  const [product, settings] = await Promise.all([prisma.product.findUnique({ where: { id } }), getSettings()]);
  if (!product) notFound();
  const canEdit = canEditBilling(session.user.role);

  return (
    <>
      <PageHeader
        title={product.name}
        actions={
          <>
            {!product.isActive && <StatusBadge tone="neutral">Inactive</StatusBadge>}
            {canEdit && (
              <>
                <Link href={`/admin/products/${product.id}/edit`} className={cn(buttonVariants({ variant: "outline" }))}>
                  Edit
                </Link>
                <ActiveButton productId={product.id} name={product.name} active={product.isActive} />
              </>
            )}
          </>
        }
      />
      <div className="max-w-3xl">
        <Panel title="Details">
          <KeyValueList
            items={[
              { label: "Description", value: product.description && <span className="whitespace-pre-wrap">{product.description}</span> },
              { label: "Unit price", value: <span className="num">{formatMoney(product.unitPrice.toString(), product.currency)}</span> },
              { label: "Currency", value: product.currency },
              { label: "Tax rate", value: product.taxRate === null ? `Default (${settings.defaultTaxRate.toString()}%)` : `${product.taxRate.toString()}%` },
              { label: "Status", value: product.isActive ? "Active" : "Inactive" },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
