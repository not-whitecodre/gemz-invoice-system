import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/lib/dal";
import { appUrl } from "@/lib/app-url";
import { NewStaffForm } from "./new-staff-form";

export const metadata = { title: "Add a person" };
export const instant = false;

export default async function NewStaffPage() {
  await connection();
  await requireAdmin();
  return (
    <>
      <PageHeader title="Add a person" description="They sign in with the email below and a temporary password you pass on to them." />
      <NewStaffForm loginUrl={`${appUrl()}/login`} />
    </>
  );
}
