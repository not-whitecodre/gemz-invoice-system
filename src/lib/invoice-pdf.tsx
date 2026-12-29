import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { InvoiceDocument } from "@/lib/invoice-document";
import { INVOICE_LOGO } from "@/lib/invoice-logo";

// Built-in Helvetica: nothing to download or bundle. It has no naira sign, so amounts print with the currency code.
const BRAND = "#0e637e";
const INK = "#1b2a30";
const MUTED = "#5b6b72";
const LINE = "#d5dde0";

const s = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontFamily: "Helvetica", fontSize: 9.5, color: INK },
  top: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: BRAND, paddingBottom: 14 },
  brand: { flexDirection: "row", gap: 10, maxWidth: "58%" },
  logo: { width: 38, height: 38 },
  company: { fontFamily: "Helvetica-Bold", fontSize: 13, color: BRAND },
  small: { fontSize: 8.5, color: MUTED },
  title: { fontFamily: "Helvetica-Bold", fontSize: 22, lineHeight: 1.1, color: BRAND, textAlign: "right", letterSpacing: 1, marginBottom: 6 },
  right: { textAlign: "right" },
  tag: { fontFamily: "Helvetica-Bold", fontSize: 10, marginTop: 4, textAlign: "right" },
  meta: { flexDirection: "row", marginTop: 18, gap: 24 },
  block: { flex: 1 },
  label: { fontFamily: "Helvetica-Bold", fontSize: 8, color: MUTED, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 3 },
  strong: { fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row" },
  thead: { flexDirection: "row", backgroundColor: "#eef3f4", borderTopWidth: 1, borderBottomWidth: 1, borderColor: LINE, marginTop: 20, paddingVertical: 6, paddingHorizontal: 6 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8, color: MUTED, textTransform: "uppercase" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: LINE, paddingVertical: 7, paddingHorizontal: 6 },
  cDesc: { flex: 1, paddingRight: 8 },
  cQty: { width: 42, textAlign: "right" },
  cPrice: { width: 92, textAlign: "right" },
  cTax: { width: 38, textAlign: "right" },
  cAmt: { width: 96, textAlign: "right" },
  totals: { alignSelf: "flex-end", width: 250, marginTop: 10 },
  tot: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  grand: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderTopWidth: 1.5, borderTopColor: BRAND, marginTop: 3 },
  section: { marginTop: 18 },
  footer: { position: "absolute", left: 40, right: 40, bottom: 24, textAlign: "center", fontSize: 8, color: MUTED },
  stamp: { fontFamily: "Helvetica-Bold", fontSize: 10, textAlign: "right", marginTop: 4 },
});

const STAMP: Record<string, { text: string; color: string }> = {
  DRAFT: { text: "DRAFT", color: MUTED },
  PAID: { text: "PAID", color: "#1a7f4b" },
  VOID: { text: "VOID", color: "#b42318" },
};

function InvoicePdf({ doc }: { doc: InvoiceDocument & object }) {
  const stamp = STAMP[doc.status];
  const sellerLines = [doc.seller.address, doc.seller.tin && `TIN: ${doc.seller.tin}`, doc.seller.rcNumber && `RC: ${doc.seller.rcNumber}`, [doc.seller.email, doc.seller.phone].filter(Boolean).join("  |  "), doc.seller.website].filter(Boolean) as string[];

  return (
    <Document title={doc.number ? `Invoice ${doc.number}` : "Draft invoice"} author={doc.seller.legalName}>
      <Page size="A4" style={s.page}>
        <Text style={s.footer} fixed render={({ pageNumber, totalPages }) => `${doc.footerNote ?? ""}${doc.footerNote ? "   |   " : ""}Page ${pageNumber} of ${totalPages}`} />
        <View style={s.top}>
          <View style={s.brand}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
            <Image src={INVOICE_LOGO} style={s.logo} />
            <View>
              <Text style={s.company}>{doc.seller.tradingName}</Text>
              {doc.seller.legalName !== doc.seller.tradingName && <Text style={s.small}>{doc.seller.legalName}</Text>}
              {sellerLines.map((l) => (
                <Text key={l} style={s.small}>
                  {l}
                </Text>
              ))}
            </View>
          </View>
          <View>
            <Text style={s.title}>INVOICE</Text>
            <Text style={[s.tag, s.right]}>{doc.number ?? "Draft"}</Text>
            {stamp && <Text style={[s.stamp, { color: stamp.color }]}>{stamp.text}</Text>}
          </View>
        </View>

        <View style={s.meta}>
          <View style={s.block}>
            <Text style={s.label}>Billed to</Text>
            <Text style={s.strong}>{doc.billTo.name}</Text>
            {doc.billTo.address && <Text>{doc.billTo.address}</Text>}
            {doc.billTo.tin && <Text>TIN: {doc.billTo.tin}</Text>}
          </View>
          <View style={[s.block, { maxWidth: 190 }]}>
            <View style={s.row}>
              <Text style={[s.label, { width: 70 }]}>Issued</Text>
              <Text>{doc.issueDate}</Text>
            </View>
            <View style={s.row}>
              <Text style={[s.label, { width: 70 }]}>Due</Text>
              <Text>{doc.dueDate}</Text>
            </View>
            <View style={s.row}>
              <Text style={[s.label, { width: 70 }]}>Currency</Text>
              <Text>{doc.currency}</Text>
            </View>
            {doc.externalReference && (
              <View style={s.row}>
                <Text style={[s.label, { width: 70 }]}>Reference</Text>
                <Text style={{ flex: 1 }}>{doc.externalReference}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={s.thead} fixed>
          <Text style={[s.th, s.cDesc]}>Description</Text>
          <Text style={[s.th, s.cQty]}>Qty</Text>
          <Text style={[s.th, s.cPrice]}>Unit price</Text>
          <Text style={[s.th, s.cTax]}>Tax</Text>
          <Text style={[s.th, s.cAmt]}>Amount</Text>
        </View>
        {doc.lines.map((l) => (
          <View key={l.id} style={s.tr} wrap={false}>
            <Text style={s.cDesc}>{l.description}</Text>
            <Text style={s.cQty}>{l.quantity}</Text>
            <Text style={s.cPrice}>{l.unitPrice}</Text>
            <Text style={s.cTax}>{l.taxRate}%</Text>
            <Text style={s.cAmt}>{l.amount}</Text>
          </View>
        ))}

        <View style={s.totals} wrap={false}>
          <View style={s.tot}>
            <Text style={{ color: MUTED }}>Subtotal</Text>
            <Text>{doc.totals.subtotal}</Text>
          </View>
          <View style={s.tot}>
            <Text style={{ color: MUTED }}>Tax</Text>
            <Text>{doc.totals.tax}</Text>
          </View>
          <View style={s.grand}>
            <Text style={[s.strong, { fontSize: 11 }]}>Total</Text>
            <Text style={[s.strong, { fontSize: 11 }]}>{doc.totals.total}</Text>
          </View>
          {doc.status !== "DRAFT" && doc.status !== "VOID" && (
            <>
              <View style={s.tot}>
                <Text style={{ color: MUTED }}>Paid</Text>
                <Text>{doc.totals.paid}</Text>
              </View>
              <View style={s.tot}>
                <Text style={s.strong}>Balance due</Text>
                <Text style={s.strong}>{doc.totals.balance}</Text>
              </View>
            </>
          )}
          {doc.totals.nairaTotal && doc.exchangeRate && (
            <Text style={[s.small, { marginTop: 4, textAlign: "right" }]}>
              At NGN {doc.exchangeRate} per {doc.currency}: {doc.totals.nairaTotal}
            </Text>
          )}
        </View>

        {doc.status === "VOID" && doc.voidReason && (
          <View style={s.section}>
            <Text style={s.label}>This invoice was voided</Text>
            <Text>{doc.voidReason}</Text>
          </View>
        )}
        {doc.bankDetails && doc.status !== "VOID" && (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>How to pay</Text>
            <Text>{doc.bankDetails}</Text>
          </View>
        )}
        {doc.notes && (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Notes</Text>
            <Text>{doc.notes}</Text>
          </View>
        )}
        {doc.terms && (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Terms</Text>
            <Text>{doc.terms}</Text>
          </View>
        )}

      </Page>
    </Document>
  );
}

/**
 * The invoice as PDF bytes. Generated on demand and never stored.
 * Uses pdf().toBlob() rather than renderToBuffer(): the latter is Node-only, and toBlob() is the call that also works when
 * this runs on Cloudflare Workers (see "Cloudflare" in CLAUDE.md for the extra build step react-pdf needs there).
 */
export async function renderInvoicePdf(doc: InvoiceDocument & object): Promise<Buffer> {
  const blob = await pdf(<InvoicePdf doc={doc} />).toBlob();
  return Buffer.from(await blob.arrayBuffer());
}

export const pdfFileName = (doc: { number: string | null; id: string }) => `${doc.number ?? `draft-${doc.id.slice(-6)}`}.pdf`;
