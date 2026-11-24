import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Logo } from "@/components/brand-mark";
import { LoginForm } from "./login-form";
import { connection } from "next/server";

export const metadata = { title: "Sign in" };

export const instant = false;

export default async function LoginPage() {
  await connection();
  const session = await auth();
  if (session?.user?.id) redirect("/admin");

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <Logo className="mb-6 justify-center" />
        <div className="rounded-lg border border-line bg-paper">
          <div className="border-b border-line bg-surface px-5 py-3">
            <h1 className="font-heading text-base font-medium">Staff sign in</h1>
          </div>
          <div className="p-5">
            <LoginForm />
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">Gemz Software internal invoicing. Staff accounts only.</p>
      </div>
    </main>
  );
}
