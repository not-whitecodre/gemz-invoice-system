import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { todayIso } from "@/lib/dates";
import { loadAgreementOptions } from "../options";
import { AgreementForm } from "../agreement-form";

export const metadata = { title: "New agreement" };
export const instant = false;

export default async function NewAgreementPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await connection();
  await requireBillingEditor();
  const { client } = await searchParams;
  const opts = await loadAgreementOptions();
  return (
    <>
      <PageHeader title="New agreement" description="Describes once how a client pays for a product. Invoices are then raised from it on the right dates." />
      <AgreementForm {...opts} today={todayIso()} presetClientId={client} />
    </>
  );
}
