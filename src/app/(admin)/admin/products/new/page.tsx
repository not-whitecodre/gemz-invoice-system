import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { getSettings } from "@/lib/settings";
import { ProductForm } from "../product-form";

export const metadata = { title: "Add product" };
export const instant = false;

export default async function NewProductPage() {
  await connection();
  await requireBillingEditor();
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="Add product" description="Something Gemz sells: a built system, a support plan, hosting." />
      <ProductForm defaultTaxRate={settings.defaultTaxRate.toString()} />
    </>
  );
}
