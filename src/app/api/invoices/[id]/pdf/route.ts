import { getStaffApiAccess } from "@/lib/dal";
import { loadInvoiceById } from "@/lib/invoice-document";
import { pdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";

// Staff download. Drafts can be previewed here; the public link never serves a draft.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await getStaffApiAccess();
  if (!access.authorized) return new Response("Sign in to download this invoice.", { status: access.status });
  const { id } = await ctx.params;
  const doc = await loadInvoiceById(id);
  if (!doc) return new Response("Invoice not found.", { status: 404 });
  // Downloads by default; ?preview=1 opens it in the browser (used for drafts).
  const disposition = new URL(req.url).searchParams.get("preview") === "1" ? "inline" : "attachment";
  const pdf = await renderInvoicePdf(doc);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `${disposition}; filename="${pdfFileName(doc)}"`, "Cache-Control": "private, no-store" },
  });
}
