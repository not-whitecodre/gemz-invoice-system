import "server-only";

/** The public address of this app (APP_URL), without a trailing slash. Links in emails are built from it. */
export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
export const publicInvoiceUrl = (token: string) => `${appUrl()}/i/${token}`;
