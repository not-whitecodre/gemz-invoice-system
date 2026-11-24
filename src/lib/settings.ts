import "server-only";
import { prisma } from "@/lib/prisma";

/** The single company-settings row. Created on first read if the seed hasn't run. */
export async function getSettings() {
  return prisma.setting.upsert({ where: { id: "gemz" }, update: {}, create: { id: "gemz" } });
}
