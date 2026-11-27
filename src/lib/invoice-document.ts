import "server-only";
import Decimal from "decimal.js";
import { formatDate, formatMoneyCode } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

/** Plain, serialisable invoice data for the PDF, the public page and the email. Money stays as strings. */
export type InvoiceDocument = Awaited<ReturnType<typeof buildDocument>>;

async function buildDocument(id: { id: string } | { publicToken: string }) {
  const [invoice, settings] = await Promise.all([
    prisma.invoice.findUnique({ where: id, include: { client: true, lines: { orderBy: { position: "asc" } } } }),
    getSettings(),
  ]);
  if (!invoice) return null;

  const isDraft = invoice.status === "DRAFT";
  const c = invoice.client;
  const draftAddress = [c.addressLine, c.city, c.state, c.country].filter(Boolean).join(", ");
  const money = (v: { toString(): string }) => formatMoneyCode(v.toString(), invoice.currency);
  const balance = new Decimal(invoice.total.toString()).minus(invoice.amountPaid.toString());
  // The naira value of a foreign-currency invoice at the rate fixed when it was issued (useful for VAT filing).
  const nairaTotal = invoice.currency !== "NGN" && invoice.exchangeRate ? new Decimal(invoice.total.toString()).times(invoice.exchangeRate.toString()).toDecimalPlaces(2) : null;

  return {
    id: invoice.id,
    publicToken: invoice.publicToken,
    number: invoice.number,
    status: invoice.status,
    currency: invoice.currency,
    issueDate: formatDate(invoice.issueDate),
    dueDate: formatDate(invoice.dueDate),
    dueIso: invoice.dueDate.toISOString().slice(0, 10),
    exchangeRate: invoice.exchangeRate?.toString() ?? null,
    externalReference: invoice.externalReference,
    notes: invoice.notes,
    terms: invoice.terms,
    voidReason: invoice.voidReason,
    clientId: invoice.clientId,
    clientName: c.name,
    billTo: {
      name: isDraft ? c.legalName || c.name : invoice.billToName,
      address: isDraft ? draftAddress : invoice.billToAddress,
      tin: isDraft ? c.tin : invoice.billToTin,
    },
    seller: {
      legalName: settings.legalName,
      tradingName: settings.tradingName,
      address: [settings.addressLine, settings.city, settings.country].filter(Boolean).join(", "),
      tin: (isDraft ? settings.tin : invoice.sellerTin) || null,
      rcNumber: settings.rcNumber || null,
      email: settings.email,
      phone: settings.phone || null,
      website: settings.website || null,
    },
    bankDetails: (invoice.currency === "NGN" ? settings.bankDetailsNgn : settings.bankDetailsUsd) || null,
    footerNote: settings.footerNote || null,
    lines: invoice.lines.map((l) => ({
      id: l.id,
      description: l.description,
      quantity: l.quantity.toString(),
      unitPrice: money(l.unitPrice),
      taxRate: l.taxRate.toString(),
      amount: money(l.lineTotal),
    })),
    totals: {
      subtotal: money(invoice.subtotal),
      tax: money(invoice.taxTotal),
      total: money(invoice.total),
      paid: money(invoice.amountPaid),
      balance: money(balance.toFixed(2)),
      nairaTotal: nairaTotal ? formatMoneyCode(nairaTotal.toFixed(2), "NGN") : null,
    },
  };
}

export const loadInvoiceById = (id: string) => buildDocument({ id });
/** For the public link. A draft has not been issued, so it is never shown. */
export async function loadInvoiceByToken(publicToken: string) {
  const doc = await buildDocument({ publicToken });
  return doc && doc.status !== "DRAFT" ? doc : null;
}
