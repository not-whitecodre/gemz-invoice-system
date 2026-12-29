import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/brand-mark";
import { verifySessionAllowingTempPassword } from "@/lib/dal";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Choose a new password" };
export const instant = false;

// Outside the /admin frame on purpose: a person on a temporary password can reach nothing else until this is done.
export default async function ChangePasswordPage() {
  await connection();
  const { session, mustChangePassword } = await verifySessionAllowingTempPassword();
  if (!mustChangePassword) redirect("/admin/account");

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <Logo className="mb-6 justify-center" />
        <div className="rounded-lg border border-line bg-paper">
          <div className="border-b border-line bg-surface px-5 py-3">
            <h1 className="font-heading text-base font-medium">Choose a new password</h1>
          </div>
          <div className="p-5">
            <p className="mb-4 text-sm text-muted-foreground">
              Hi {session.user.name ?? "there"}, you signed in with a temporary password. Choose your own to continue. Type the temporary one first.
            </p>
            <PasswordForm currentLabel="Temporary password" />
          </div>
        </div>
      </div>
    </main>
  );
}
