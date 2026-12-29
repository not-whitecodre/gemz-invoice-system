import { connection } from "next/server";
import { KeyValueList } from "@/components/data/key-value-list";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { PasswordForm } from "@/app/change-password/password-form";
import { requireStaff } from "@/lib/dal";
import { ROLE_LABEL } from "@/lib/roles";

export const metadata = { title: "My account" };
export const instant = false;

export default async function AccountPage() {
  await connection();
  const session = await requireStaff();
  return (
    <>
      <PageHeader title="My account" />
      <div className="flex max-w-xl flex-col gap-4">
        <Panel title="You">
          <KeyValueList
            items={[
              { label: "Name", value: session.user.name },
              { label: "Email", value: session.user.email },
              { label: "Role", value: ROLE_LABEL[session.user.role] },
            ]}
          />
        </Panel>
        <Panel title="Change password">
          <p className="mb-4 text-sm text-muted-foreground">Changing it signs you out on every other device.</p>
          <PasswordForm />
        </Panel>
      </div>
    </>
  );
}
