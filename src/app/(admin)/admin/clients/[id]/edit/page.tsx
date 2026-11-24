import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireBillingEditor } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { ClientForm } from "../../client-form";

export const metadata = { title: "Edit client" };
export const instant = false;

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireBillingEditor();
  const { id } = await params;
  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) notFound();

  return (
    <>
      <PageHeader title={`Edit ${client.name}`} description="Changes apply to new invoices. Invoices already sent keep the details they were sent with." />
      <ClientForm
        clientId={client.id}
        initial={{
          name: client.name, legalName: client.legalName, tin: client.tin, email: client.email, phone: client.phone,
          addressLine: client.addressLine, city: client.city, state: client.state, country: client.country,
          currency: client.currency, notes: client.notes,
        }}
      />
    </>
  );
}
