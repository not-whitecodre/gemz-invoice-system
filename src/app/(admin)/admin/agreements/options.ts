import "server-only";
import { prisma } from "@/lib/prisma";

/** Clients and products an agreement can be made for. */
export async function loadAgreementOptions() {
  const [clients, products] = await Promise.all([
    prisma.client.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true, currency: true } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unitPrice: true, currency: true } }),
  ]);
  return { clients, products: products.map((p) => ({ id: p.id, name: p.name, unitPrice: p.unitPrice.toString(), currency: p.currency })) };
}
