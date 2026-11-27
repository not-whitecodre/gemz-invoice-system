import "server-only";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

/** What the invoice form needs to offer: clients, products and the company defaults. */
export async function loadFormOptions() {
  const [clients, products, settings] = await Promise.all([
    prisma.client.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true, currency: true } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    getSettings(),
  ]);
  return {
    clients,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      unitPrice: p.unitPrice.toString(),
      currency: p.currency,
      taxRate: p.taxRate === null ? null : p.taxRate.toString(),
    })),
    defaultTaxRate: settings.defaultTaxRate.toString(),
    defaultDueDays: settings.defaultDueDays,
  };
}
