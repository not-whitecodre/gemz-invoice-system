import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso } from "@/lib/dates";
import { loadFormOptions } from "../form-options";
import { InvoiceForm } from "../invoice-form";

export const metadata = { title: "New invoice" };
export const instant = false;

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await connection();
  await requireBillingEditor();
  const { client } = await searchParams;
  const opts = await loadFormOptions();
  return (
    <>
      <PageHeader title="New invoice" description="Saved as a draft first. It gets its number when you send it." />
      <InvoiceForm {...opts} today={todayIso()} presetClientId={client} />
    </>
  );
}
