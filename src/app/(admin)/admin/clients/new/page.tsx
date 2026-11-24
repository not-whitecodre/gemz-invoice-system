import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { ClientForm } from "../client-form";

export const metadata = { title: "Add client" };
export const instant = false;

export default async function NewClientPage() {
  await connection();
  await requireBillingEditor();
  return (
    <>
      <PageHeader title="Add client" description="A company Gemz bills. You can add the people who receive invoices after saving." />
      <ClientForm />
    </>
  );
}
