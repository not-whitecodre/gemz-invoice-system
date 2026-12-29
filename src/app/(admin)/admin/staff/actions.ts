"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { ROLE_LABEL } from "@/lib/roles";
import { BCRYPT_COST, generateTempPassword } from "@/lib/staff-password";
import { fieldErrors, STAFF_ROLES, staffSchema, type StaffInput } from "@/lib/validation";

type Fail = { ok: false; error: string; fields?: Record<string, string> };
export type Result = { ok: true } | Fail;
export type PasswordResult = { ok: true; tempPassword: string } | Fail;

type Role = (typeof STAFF_ROLES)[number];

/**
 * Locks every active Admin row until the transaction ends, so two Admins cannot demote or deactivate each other at the
 * same moment and leave nobody able to manage accounts.
 */
async function otherActiveAdmins(tx: Prisma.TransactionClient, exceptId: string): Promise<number> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "StaffUser" WHERE role = 'ADMIN' AND "isActive" = true FOR UPDATE`;
  return rows.filter((r) => r.id !== exceptId).length;
}

export async function createStaffAction(input: StaffInput): Promise<PasswordResult & { id?: string }> {
  const session = await requireAdmin();
  const parsed = staffSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  const d = parsed.data;

  if (await prisma.staffUser.findUnique({ where: { email: d.email }, select: { id: true } })) {
    return { ok: false, error: "Fix the highlighted fields.", fields: { email: "Someone with this email already has an account." } };
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_COST);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.staffUser.create({ data: { name: d.name, email: d.email, role: d.role, passwordHash, mustChangePassword: true } });
      await logAudit(tx, { actorId: session.user.id, action: "Added a staff account", entityType: "StaffUser", entityId: user.id, detail: `${d.name} (${d.email}) as ${ROLE_LABEL[d.role]}` });
      return user;
    });
    revalidatePath("/admin/staff");
    return { ok: true, tempPassword, id: created.id };
  } catch {
    // The unique email index is the real guard: a second Admin may have added the same address a moment ago.
    return { ok: false, error: "Fix the highlighted fields.", fields: { email: "Someone with this email already has an account." } };
  }
}

export async function updateStaffRoleAction(id: string, role: Role): Promise<Result> {
  const session = await requireAdmin();
  if (!STAFF_ROLES.includes(role)) return { ok: false, error: "Choose a role." };
  if (id === session.user.id) return { ok: false, error: "You can't change your own role. Ask another Admin." };

  return prisma.$transaction(async (tx): Promise<Result> => {
    const others = await otherActiveAdmins(tx, id);
    const target = await tx.staffUser.findUnique({ where: { id }, select: { name: true, role: true, isActive: true } });
    if (!target) return { ok: false, error: "That person could not be found." };
    if (target.role === role) return { ok: true };
    if (target.role === "ADMIN" && target.isActive && others === 0) return { ok: false, error: "There must always be at least one active Admin." };

    await tx.staffUser.update({ where: { id }, data: { role } });
    await logAudit(tx, { actorId: session.user.id, action: "Changed a staff role", entityType: "StaffUser", entityId: id, detail: `${target.name}: ${ROLE_LABEL[target.role]} to ${ROLE_LABEL[role]}` });
    revalidatePath("/admin/staff");
    revalidatePath(`/admin/staff/${id}`);
    return { ok: true };
  });
}

export async function setStaffActiveAction(id: string, active: boolean): Promise<Result> {
  const session = await requireAdmin();
  if (id === session.user.id) return { ok: false, error: "You can't deactivate your own account. Ask another Admin." };

  return prisma.$transaction(async (tx): Promise<Result> => {
    const others = await otherActiveAdmins(tx, id);
    const target = await tx.staffUser.findUnique({ where: { id }, select: { name: true, role: true, isActive: true } });
    if (!target) return { ok: false, error: "That person could not be found." };
    if (target.isActive === active) return { ok: true };
    if (!active && target.role === "ADMIN" && others === 0) return { ok: false, error: "There must always be at least one active Admin." };

    // Bumping sessionVersion ends any session they have open, wherever it is.
    await tx.staffUser.update({ where: { id }, data: active ? { isActive: true } : { isActive: false, sessionVersion: { increment: 1 } } });
    await logAudit(tx, { actorId: session.user.id, action: active ? "Reactivated a staff account" : "Deactivated a staff account", entityType: "StaffUser", entityId: id, detail: target.name });
    revalidatePath("/admin/staff");
    revalidatePath(`/admin/staff/${id}`);
    return { ok: true };
  });
}

export async function resetStaffPasswordAction(id: string): Promise<PasswordResult> {
  const session = await requireAdmin();
  if (id === session.user.id) return { ok: false, error: "Change your own password from My account." };

  const target = await prisma.staffUser.findUnique({ where: { id }, select: { name: true, isActive: true } });
  if (!target) return { ok: false, error: "That person could not be found." };
  if (!target.isActive) return { ok: false, error: "Reactivate this account before resetting its password." };

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_COST);
  await prisma.$transaction(async (tx) => {
    await tx.staffUser.update({ where: { id }, data: { passwordHash, mustChangePassword: true, sessionVersion: { increment: 1 } } });
    await logAudit(tx, { actorId: session.user.id, action: "Reset a staff password", entityType: "StaffUser", entityId: id, detail: target.name });
  });
  revalidatePath(`/admin/staff/${id}`);
  return { ok: true, tempPassword };
}
