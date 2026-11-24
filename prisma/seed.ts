import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// Idempotent: safe to run again. It creates the admin and a little demo data if missing and never deletes anything.
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }) });

async function main() {
  const email = process.env.SEEDED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEEDED_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set SEEDED_ADMIN_EMAIL and SEEDED_ADMIN_PASSWORD in .env first.");
  if (password.length < 10) throw new Error("SEEDED_ADMIN_PASSWORD must be at least 10 characters.");

  const existing = await prisma.staffUser.findUnique({ where: { email } });
  if (!existing) {
    await prisma.staffUser.create({
      data: { email, name: "Damilare", passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" },
    });
    console.log(`Created admin ${email}`);
  } else {
    console.log(`Admin ${email} already exists, left unchanged`);
  }

  await prisma.setting.upsert({ where: { id: "gemz" }, update: {}, create: { id: "gemz" } });

  // Demo data, matched by name so a second run adds nothing.
  const demoClients = [
    { name: "FMS Hydrodive Group", city: "Lagos", currency: "USD", contact: { name: "Accounts Desk", email: "accounts@example.com" } },
    { name: "Ticketswipe", city: "Lagos", currency: "NGN", contact: { name: "Finance Lead", email: "finance@example.com" } },
  ];
  for (const c of demoClients) {
    const found = await prisma.client.findFirst({ where: { name: c.name } });
    if (found) continue;
    await prisma.client.create({
      data: {
        name: c.name,
        city: c.city,
        currency: c.currency,
        contacts: { create: { name: c.contact.name, email: c.contact.email, isPrimary: true } },
      },
    });
  }

  const demoProducts = [
    { name: "Custom software development", unitPrice: "1500000.00", currency: "NGN" },
    { name: "Monthly support and maintenance", unitPrice: "250000.00", currency: "NGN" },
    { name: "Hosting and infrastructure (monthly)", unitPrice: "150.00", currency: "USD" },
  ];
  for (const p of demoProducts) {
    const found = await prisma.product.findFirst({ where: { name: p.name } });
    if (!found) await prisma.product.create({ data: p });
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
