import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";

const loadSession = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const staff = await prisma.staffUser.findUnique({
    where: { id: session.user.id },
    select: { isActive: true, role: true, sessionVersion: true, mustChangePassword: true },
  });
  if (!staff?.isActive || staff.sessionVersion !== session.user.sessionVersion) redirect("/login");

  return { session: { ...session, user: { ...session.user, role: staff.role } }, mustChangePassword: staff.mustChangePassword };
});

/**
 * The signed-in staff member, re-checked against the database on every request (deactivation signs out at once).
 * Someone who still has a temporary password is sent to /change-password first, so no other page or action works for them.
 */
export async function verifySession() {
  const { session, mustChangePassword } = await loadSession();
  if (mustChangePassword) redirect("/change-password");
  return session;
}

/** Only for the change-password page and action: signed in, but allowed to still be on a temporary password. */
export async function verifySessionAllowingTempPassword() {
  return loadSession();
}

export async function requireStaff() {
  return verifySession();
}

/** Admin and Finance. Viewers are sent back to the overview. */
export async function requireBillingEditor() {
  const session = await verifySession();
  if (!canEditBilling(session.user.role)) redirect("/admin");
  return session;
}

export async function requireAdmin() {
  const session = await verifySession();
  if (session.user.role !== "ADMIN") redirect("/admin");
  return session;
}

export async function getStaffApiAccess() {
  const session = await auth();
  if (!session?.user?.id) return { authorized: false as const, status: 401 as const };

  const staff = await prisma.staffUser.findUnique({
    where: { id: session.user.id },
    select: { isActive: true, role: true, sessionVersion: true, mustChangePassword: true },
  });
  if (!staff?.isActive || staff.sessionVersion !== session.user.sessionVersion || staff.mustChangePassword) {
    return { authorized: false as const, status: 401 as const };
  }
  return { authorized: true as const, staffUserId: session.user.id, role: staff.role };
}
