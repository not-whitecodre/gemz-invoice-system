import { signOut } from "@/auth";
import { AdminShell } from "@/components/shell/admin-shell";
import { requireStaff } from "@/lib/dal";
import { ROLE_LABEL, canEditBilling } from "@/lib/roles";
import { connection } from "next/server";

export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await requireStaff();

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <AdminShell
      name={session.user.name ?? session.user.email ?? "Staff"}
      roleLabel={ROLE_LABEL[session.user.role]}
      isAdmin={session.user.role === "ADMIN"}
      canEdit={canEditBilling(session.user.role)}
      signOutAction={signOutAction}
    >
      {children}
    </AdminShell>
  );
}
