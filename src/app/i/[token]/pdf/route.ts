import { loadInvoiceByToken } from "@/lib/invoice-document";
import { pdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";

// Public: whoever holds the link can download. The token is random and never shown in the admin list.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const doc = await loadInvoiceByToken(token);
  if (!doc) return new Response("Invoice not found.", { status: 404 });
  const pdf = await renderInvoicePdf(doc);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdfFileName(doc)}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
