import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditBilling } from "@/lib/roles";

/** The signed-in staff member, re-checked against the database on every request (deactivation signs out at once). */
export const verifySession = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const staff = await prisma.staffUser.findUnique({
    where: { id: session.user.id },
    select: { isActive: true, role: true, sessionVersion: true },
  });
  if (!staff?.isActive || staff.sessionVersion !== session.user.sessionVersion) redirect("/login");

  return { ...session, user: { ...session.user, role: staff.role } };
});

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
    select: { isActive: true, role: true, sessionVersion: true },
  });
  if (!staff?.isActive || staff.sessionVersion !== session.user.sessionVersion) {
    return { authorized: false as const, status: 401 as const };
  }
  return { authorized: true as const, staffUserId: session.user.id, role: staff.role };
}
