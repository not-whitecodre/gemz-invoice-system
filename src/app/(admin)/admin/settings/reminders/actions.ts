"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { fieldErrors, reminderSchema, type ReminderInput } from "@/lib/validation";

export type Result = { ok: true } | { ok: false; error: string; fields?: Record<string, string> };

export async function saveRemindersAction(input: ReminderInput): Promise<Result> {
  const session = await requireAdmin();
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  const d = parsed.data;
  const steps = [...d.steps].sort((a, b) => a - b).join(",");
  const before = await prisma.setting.findUnique({ where: { id: "gemz" }, select: { remindersEnabled: true } });
  const data = { remindersEnabled: d.enabled, reminderSteps: steps, reminderSubject: d.subject, reminderBody: d.body };
  await prisma.setting.upsert({ where: { id: "gemz" }, update: data, create: { id: "gemz", ...data } });
  await logAudit(prisma, {
    actorId: session.user.id,
    action: before?.remindersEnabled !== d.enabled ? (d.enabled ? "Switched payment reminders on" : "Switched payment reminders off") : "Updated payment reminders",
    entityType: "Setting",
    entityId: "gemz",
    detail: `Steps: ${steps || "none"}`,
  });
  revalidatePath("/admin/settings/reminders");
  return { ok: true };
}
