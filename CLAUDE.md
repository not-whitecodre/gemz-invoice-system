# Gemz Invoicing

In-house invoicing and billing for Gemz Software: bills client companies for the software Gemz delivers. Staff-only
login for now. Requirements (plain language, F-1..F-60, Q-1..Q-16): `docs/Gemz-Invoicing-Requirements.pdf`.

## Stack
Next.js 16 App Router + TypeScript, `src/` with `@/*`, npm. Prisma 7 + `@prisma/adapter-pg` on Postgres (Supabase for
dev; production on Cloudflare via Hyperdrive; dev is tested on Vercel). next-auth v5 credentials (staff only), zod,
shadcn/ui `base-nova` on Base UI, Tailwind v4, lucide-react, sonner, next-themes, nodemailer, `@react-pdf/renderer`
(PDFs generated on demand, not stored), decimal.js. Copy conventions from `../gemz-support-system` where useful.

## Commands
`npm run dev`, `npm run db:migrate` (uses DIRECT_URL), `npm run db:seed`, `npm run db:studio`, `npx tsc --noEmit`, `npx eslint src`.
Run `next build` only after the user has stopped their dev server.

## Database rules
- `DATABASE_URL` is the pooled Supabase URL (6543) for the app; `DIRECT_URL` (5432) is for migrations (`prisma.config.ts`).
- Money is always `Decimal` in the database and a string or decimal.js in code. Never a float. Format with `src/lib/format.ts`.
- Currency is per invoice (NGN and USD from the start). The exchange rate is stored at issue. Totals never mix currencies.
- Tax is per line (VAT 7.5% default, configurable in Settings). Store seller and client TIN and an external reference.
- Sent invoices are immutable: void with a reason, never delete. Numbers are gapless and assigned from `NumberSequence`
  inside the transaction that sends the invoice. Payments are reversed, not edited.
- Clients never sign in for now. Their people are `Contact` rows. Each invoice has a `publicToken` for `/i/[token]`.
- Never delete demo/seed data. The seed is idempotent.

## Auth and roles
`src/auth.ts` (own cookie name), `src/lib/dal.ts` (`requireStaff`, `requireBillingEditor`, `requireAdmin`; re-checks the
database every request), `src/lib/roles.ts`. Roles: Admin (everything), Finance (create and change billing), Viewer (read).
Check the role in every server action, not only in the UI.
`APP_URL` must be the real address, and `https://...` in every deployed environment: the session cookie's `__Secure-` name and
Secure flag are chosen from it (browsers drop a `__Secure-` cookie on plain http, which looks like "logged out on the next click").

## Dynamic pages
`cacheComponents` is on (copied from the support system). Every page or layout under `/admin` (and `/login`) that reads the
session or the database must start with `await connection()` from `next/server` and export `const instant = false`,
otherwise Next reports a "Blocking Route" error.

## Email
The mailbox is set in the app (Settings > Email sender), not in `.env`. Pattern ported from ticketswipe: password
encrypted with AES-256-GCM (`SMTP_SETTINGS_ENCRYPTION_KEY`), a check-then-save flow with a 10-minute signed ticket, test
email. `deliverEmail()` never throws; failures are recorded on `InvoiceEmail` and can be resent. Server actions return
`{ ok, error }` rather than throwing, because thrown messages are hidden in production.
Cloudflare production: what was tested in the Workers runtime and what is still to do (SMTP port 587 works and 465 does not as written, react-pdf needs a yoga wasm alias, per-request Prisma client, Cron Trigger, Workers Paid for bcrypt) is in `docs/cloudflare.md`. Not deployed there yet.
PDF gotcha: a page-level `lineHeight` in react-pdf silently drops the fixed footer; leave it off the page style.

## Design
Fit the palette to the product; these are this app's choices, not global rules. Zoho Books-like: dark top bar, light
sidebar, bordered panels with a header strip (`Panel`), dense tables. Sharp corners (2px to 4px, set in
`globals.css`; only avatars are round). Teal brand ramp from the logo (`#0e637e`) in `src/styles/tokens.css`; status colours
(success, info, warning, overdue, danger, neutral) are deliberately separate from the brand teal. Poppins for the wordmark
and headings, Inter for the UI, `.num` for tabular figures. Mobile first (320px), no hover-only UI.
Components use semantic tokens, never raw hex. Live reference at `/admin/design-system`.
Brand assets are in `public/brand/` (mark only; the wordmark is live text in `components/brand-mark.tsx`).

## Responsive rules (checked at 320, 768 and 1280px, light and dark)
- Nothing is wider than the viewport. The page never scrolls sideways; only a deliberate inner scroller (a tab row) may.
- Lists use `DataList`: tappable cards below 768px, a table from 768px. Never a table that scrolls sideways on a phone.
- Tap targets are at least 40px on touch (`pointer-coarse:` sizes are built into Button, Input, Tabs). Nothing is hover-only.
- Sidebar is a drawer below 1024px. The top bar fits 320px: icons only, no labels, below 640px.
- Long names and emails wrap or truncate; amounts use `.num` and the `formatMoney` helper, never a float.
- Forms are full pages, not dialogs. Long forms end with `FormActionBar` (sticky, total on the right).
- Shared pieces live in `src/components` (`panel`, `page-header`, `empty-state`, `status-badge`, `form-action-bar`, `data/*`,
  `inputs/*`, `state-pages`). Check any new piece on `/admin/design-system` before using it. Ids in client components come from
  `useId`, never a module counter (it causes hydration mismatches).

## Structure
`src/app/(admin)/admin/*` signed-in app, `src/app/login`, `src/app/i/[token]` public invoice and its PDF, `src/app/api/invoices/[id]/pdf` staff PDF,
`src/components/ui` shadcn, `src/components/shell` frame, `src/lib/*` server logic, `prisma/schema.prisma` and `seed.ts`.

## Status
Built: schema and first migration, auth, shell, complete design system, email sender settings, clients and contacts, products,
company details (Settings), invoices (draft, edit, send with gapless number, void, delete draft), invoice PDF
(`lib/invoice-pdf.tsx`, Helvetica, amounts as "NGN 1,000.00", logo held in code as `lib/invoice-logo.ts`), email with PDF attached, public link `/i/[token]` ("Replace link" on the invoice swaps the token and kills the old link, audit-logged), payments (record on one invoice or one payment over several invoices from the client page via `Payment.batchId`, reverse with a reason, status recomputed from the un-reversed payments in `lib/payments.ts`, no overpayment, receipt email with the invoice attached).
agreements (client + product, cycle, discount, optional stages as percent or fixed amounts, pause/resume/end, auto-send flag; pure date/discount/stage maths in `lib/agreements.ts`; once invoices exist the product, cycle and start date are locked, price changes apply to future invoices only).
recurring billing (`lib/billing.ts` `generateDueInvoices`: drafts per due period or stage, catch-up up to 12 periods, discount as a negative line, one period never billed twice via unique agreement+period or one invoice per stage; "Create invoice now" and "Bill all due" buttons; daily job at `/api/cron/billing` guarded by `CRON_SECRET`, scheduled in `vercel.json` for the Vercel dev deploy; agreements with auto-send issue and email through the same `lib/invoice-issue.ts` and `lib/invoice-send.ts` as the buttons).
overview (`lib/reports.ts`: per-currency owed, overdue, received this month, ageing buckets, needs-attention list; currencies are never summed), audit log viewer (`/admin/audit`, read-only, all staff), CSV exports (`/admin/reports`, `/api/export/[kind]`; `lib/csv.ts` adds a BOM and escapes formula cells; invoice list filters are shared via `lib/invoice-filters.ts`), payment reminders (Settings > Payment reminders, admin only, off by default; `lib/reminders.ts`: one email per invoice per step, claimed before sending via unique invoice+kind+offsetDays, only the latest reached step is sent after a gap, failures are recorded and not retried; "Send reminder" button on the invoice; the daily `/api/cron/billing` job runs billing then reminders).
staff accounts (`/admin/staff`, Admin only: add a person with a one-time temporary password, change role, deactivate/reactivate, reset password; cannot change or deactivate yourself, and the last active Admin is protected by a row lock in `staff/actions.ts`; everything is audit-logged without passwords). `StaffUser.mustChangePassword` sends a person on a temporary password to `/change-password` (outside the `/admin` frame) via `lib/dal.ts` until they choose their own; "My account" (`/admin/account`) uses the same form, and a password change bumps `sessionVersion` then signs the person straight back in.
Next: the open items (real company details, mailbox test, production login check, Inter font for the naira sign, a trial deploy on Cloudflare), then R1.5 (credit notes, quotes, client statements, online payment). Release plan is in the requirements PDF.
