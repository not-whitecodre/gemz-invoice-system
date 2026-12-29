"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { logAudit } from "@/lib/audit";
import { verifySessionAllowingTempPassword } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { BCRYPT_COST } from "@/lib/staff-password";
import { fieldErrors, passwordChangeSchema, type PasswordChangeInput } from "@/lib/validation";

export type Result = { ok: true } | { ok: false; error: string; fields?: Record<string, string> };

/**
 * Changes the signed-in person's own password. Every other session of theirs ends (sessionVersion is bumped), and this
 * one is replaced by a fresh sign-in, so they land on the overview without typing anything again.
 */
export async function changePasswordAction(input: PasswordChangeInput): Promise<Result> {
  const { session } = await verifySessionAllowingTempPassword();
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };

  const staff = await prisma.staffUser.findUnique({ where: { id: session.user.id }, select: { email: true, passwordHash: true } });
  if (!staff) return { ok: false, error: "Your account could not be found." };
  if (!(await bcrypt.compare(parsed.data.current, staff.passwordHash))) {
    return { ok: false, error: "Fix the highlighted fields.", fields: { current: "That isn't your current password." } };
  }

  const passwordHash = await bcrypt.hash(parsed.data.next, BCRYPT_COST);
  await prisma.$transaction(async (tx) => {
    await tx.staffUser.update({ where: { id: session.user.id }, data: { passwordHash, mustChangePassword: false, sessionVersion: { increment: 1 } } });
    await logAudit(tx, { actorId: session.user.id, action: "Changed own password", entityType: "StaffUser", entityId: session.user.id });
  });

  try {
    await signIn("credentials", { email: staff.email, password: parsed.data.next, redirectTo: "/admin" });
  } catch (error) {
    if (error instanceof AuthError) redirect("/login");
    throw error; // the redirect after a successful sign-in is thrown on purpose
  }
  return { ok: true };
}
