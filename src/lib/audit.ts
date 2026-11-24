import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type Db = Pick<typeof prisma, "auditLog"> | Prisma.TransactionClient;

/** One line in the audit trail. Never put passwords or secrets in `detail`. */
export async function logAudit(
  db: Db,
  entry: { actorId: string | null; action: string; entityType: string; entityId?: string | null; detail?: string | null },
) {
  await db.auditLog.create({
    data: { actorId: entry.actorId, action: entry.action, entityType: entry.entityType, entityId: entry.entityId ?? null, detail: entry.detail ?? null },
  });
}
