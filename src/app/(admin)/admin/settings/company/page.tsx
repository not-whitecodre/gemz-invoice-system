import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/lib/dal";
import { getSettings } from "@/lib/settings";
import { CompanyForm } from "./company-form";

export const metadata = { title: "Company details" };
export const instant = false;

export default async function CompanyPage() {
  await connection();
  await requireAdmin();
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Company details" description="Printed on every invoice. Changing them never alters an invoice that has already been sent." />
      <CompanyForm
        initial={{
          legalName: s.legalName, tradingName: s.tradingName, addressLine: s.addressLine, city: s.city, country: s.country,
          tin: s.tin, rcNumber: s.rcNumber, email: s.email, phone: s.phone, website: s.website,
          bankDetailsNgn: s.bankDetailsNgn, bankDetailsUsd: s.bankDetailsUsd, footerNote: s.footerNote,
          invoicePrefix: s.invoicePrefix, defaultTaxRate: s.defaultTaxRate.toString(), defaultDueDays: String(s.defaultDueDays),
        }}
      />
    </>
  );
}
