import { signOut } from "@/auth";
import { AdminShell } from "@/components/shell/admin-shell";
import { requireStaff } from "@/lib/dal";
import { ROLE_LABEL } from "@/lib/roles";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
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
      signOutAction={signOutAction}
    >
      {children}
    </AdminShell>
  );
}
