import { z } from "zod";

export const CURRENCIES = ["NGN", "USD", "GBP", "EUR"] as const;

// Optional text from a form: blank becomes null.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .transform((v) => v.toLowerCase())
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const clientSchema = z.object({
  name: z.string().trim().min(1, "Enter the client's name.").max(120, "Keep the name under 120 characters."),
  legalName: optionalText(160),
  tin: optionalText(30),
  email: optionalEmail,
  phone: optionalText(40),
  addressLine: optionalText(200),
  city: optionalText(80),
  state: optionalText(80),
  country: z.string().trim().min(1, "Enter a country.").max(80),
  currency: z.enum(CURRENCIES, "Choose a currency."),
  notes: optionalText(2000),
});
// What the form sends: every field is a string. The schema narrows currency and turns blanks into null.
export type ClientInput = Record<keyof z.input<typeof clientSchema>, string>;

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter the contact's name.").max(120),
  email: z.string().trim().toLowerCase().min(1, "Enter an email address.").max(254).pipe(z.email("Enter a valid email address.")),
  phone: optionalText(40),
  role: optionalText(80),
});
export type ContactInput = z.input<typeof contactSchema>;

/** First error message per field, for showing under each input. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

// Money and rates arrive as strings from the form and stay strings until Prisma stores them as Decimal.
const amount = z
  .string()
  .trim()
  .regex(/^\d{1,16}(\.\d{1,2})?$/, "Enter an amount like 250000 or 1500.50.");

const optionalRate = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100), "Enter a rate from 0 to 100, like 7.5.")
  .transform((v) => (v === "" ? null : v));

export const productSchema = z.object({
  name: z.string().trim().min(1, "Enter the product's name.").max(120, "Keep the name under 120 characters."),
  description: optionalText(500),
  unitPrice: amount,
  currency: z.enum(CURRENCIES, "Choose a currency."),
  taxRate: optionalRate,
});
// What the form sends: every field is a string.
export type ProductInput = Record<keyof z.input<typeof productSchema>, string>;

// ---- Company settings (printed on every invoice) ----
const requiredText = (label: string, max: number) => z.string().trim().min(1, `Enter ${label}.`).max(max, `Keep this under ${max} characters.`);
const looseText = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);

export const companySchema = z.object({
  legalName: requiredText("the legal name", 160),
  tradingName: requiredText("the trading name", 160),
  addressLine: looseText(200),
  city: looseText(80),
  country: requiredText("a country", 80),
  tin: looseText(30),
  rcNumber: looseText(30),
  email: z.string().trim().toLowerCase().min(1, "Enter an email address.").max(254).pipe(z.email("Enter a valid email address.")),
  phone: looseText(40),
  website: looseText(200),
  bankDetailsNgn: looseText(1000),
  bankDetailsUsd: looseText(1000),
  footerNote: looseText(500),
  invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,8}$/, "Use 1 to 8 letters or numbers, like INV."),
  defaultTaxRate: optionalRate.refine((v) => v !== null, "Enter a rate from 0 to 100, like 7.5."),
  defaultDueDays: z.string().trim().regex(/^\d{1,3}$/, "Enter a whole number of days, like 14."),
});
export type CompanyInput = Record<keyof z.input<typeof companySchema>, string>;

// ---- Invoices ----
const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.").refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "Choose a date.");

const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, "Enter a quantity like 1 or 2.5.")
  .refine((v) => Number(v) > 0, "Quantity must be more than zero.");

const rate = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a rate from 0 to 100.")
  .refine((v) => Number(v) <= 100, "Enter a rate from 0 to 100.");

// A line's unit price may be negative: that is how a discount is shown on an invoice. The invoice total must still be above zero to send.
const signedAmount = z
  .string()
  .trim()
  .regex(/^-?\d{1,16}(\.\d{1,2})?$/, "Enter an amount like 250000 or 1500.50 (a discount is negative, like -5000).");

export const invoiceLineSchema = z.object({
  productId: z.string().trim().max(40).optional().transform((v) => v || null),
  description: z.string().trim().min(1, "Describe what is being billed.").max(300, "Keep the description under 300 characters."),
  quantity,
  unitPrice: signedAmount,
  taxRate: rate,
});

export const invoiceSchema = z.object({
  clientId: z.string().trim().min(1, "Choose a client."),
  currency: z.enum(CURRENCIES, "Choose a currency."),
  issueDate: isoDate,
  dueDate: isoDate,
  exchangeRate: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,12}(\.\d{1,6})?$/.test(v) && Number(v) > 0), "Enter a rate like 1500 or 1480.25.")
    .transform((v) => (v === "" ? null : v)),
  externalReference: optionalText(80),
  notes: optionalText(2000),
  terms: optionalText(2000),
  lines: z.array(invoiceLineSchema).min(1, "Add at least one line.").max(100, "An invoice can have up to 100 lines."),
}).refine((v) => v.dueDate >= v.issueDate, { path: ["dueDate"], message: "The due date can't be before the issue date." });

export type InvoiceInput = {
  clientId: string;
  currency: string;
  issueDate: string;
  dueDate: string;
  exchangeRate: string;
  externalReference: string;
  notes: string;
  terms: string;
  lines: { productId?: string; description: string; quantity: string; unitPrice: string; taxRate: string }[];
};

/** Like fieldErrors, but a problem on a line is reported once under "lines" as "Line 2: ...". */
export function invoiceFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const [first, index] = issue.path;
    const key = String(first ?? "form");
    const message = key === "lines" && typeof index === "number" ? `Line ${index + 1}: ${issue.message}` : issue.message;
    if (!(key in out)) out[key] = message;
  }
  return out;
}

// ---- Payments ----
export const paymentSchema = z.object({
  amount: amount.refine((v) => Number(v) > 0, "Enter an amount more than zero."),
  paidAt: isoDate,
  method: z.enum(["BANK_TRANSFER", "CARD", "CASH", "CHEQUE", "OTHER"], "Choose how it was paid."),
  reference: optionalText(80),
  note: optionalText(500),
});
export type PaymentInput = { amount: string; paidAt: string; method: string; reference: string; note: string };

// ---- Agreements ----
export const agreementSchema = z
  .object({
    clientId: z.string().trim().min(1, "Choose a client."),
    productId: z.string().trim().min(1, "Choose a product."),
    title: z.string().trim().min(1, "Give the agreement a title.").max(160, "Keep the title under 160 characters."),
    amount: amount.refine((v) => Number(v) > 0, "Enter an amount more than zero."),
    currency: z.enum(CURRENCIES, "Choose a currency."),
    cycle: z.enum(["ONE_OFF", "MONTHLY", "QUARTERLY", "ANNUALLY"], "Choose how often it is billed."),
    startDate: isoDate,
    endDate: z.string().trim().transform((v) => (v === "" ? null : v)).pipe(isoDate.nullable()),
    discountType: z.enum(["NONE", "PERCENT", "FIXED"]),
    discountValue: z.string().trim(),
    autoSend: z.boolean(),
    notes: optionalText(2000),
    milestones: z
      .array(
        z.object({
          label: z.string().trim().min(1, "Name each stage.").max(120, "Keep stage names under 120 characters."),
          kind: z.enum(["PERCENT", "FIXED"]),
          value: z.string().trim().regex(/^\d{1,16}(\.\d{1,2})?$/, "Enter a number like 30 or 250000.50."),
          billingDate: isoDate,
        }),
      )
      .max(24, "Up to 24 stages."),
  })
  .superRefine((v, ctx) => {
    const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.endDate && v.endDate < v.startDate) bad("endDate", "The end date can't be before the start date.");
    if (v.discountType === "PERCENT") {
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(v.discountValue) || Number(v.discountValue) <= 0 || Number(v.discountValue) >= 100) bad("discountValue", "Enter a percentage between 0 and 100, like 10.");
    } else if (v.discountType === "FIXED") {
      if (!/^\d{1,16}(\.\d{1,2})?$/.test(v.discountValue) || Number(v.discountValue) <= 0) bad("discountValue", "Enter an amount like 50000.");
      else if (Number(v.discountValue) >= Number(v.amount)) bad("discountValue", "The discount must be less than the amount.");
    }
    if (v.autoSend && v.currency !== "NGN") bad("autoSend", "Automatic sending is for naira agreements. A foreign-currency invoice needs its exchange rate typed first.");
    if (v.cycle !== "ONE_OFF" && v.milestones.length > 0) bad("milestones", "Stages are only for one-off agreements.");
  });

export type AgreementInput = {
  clientId: string;
  productId: string;
  title: string;
  amount: string;
  currency: string;
  cycle: string;
  startDate: string;
  endDate: string;
  discountType: string;
  discountValue: string;
  autoSend: boolean;
  notes: string;
  milestones: { label: string; kind: string; value: string; billingDate: string }[];
};

/** Like fieldErrors, but a problem on a stage is reported once under "milestones" as "Stage 2: ...". */
export function agreementFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const [first, index] = issue.path;
    const key = String(first ?? "form");
    const message = key === "milestones" && typeof index === "number" ? `Stage ${index + 1}: ${issue.message}` : issue.message;
    if (!(key in out)) out[key] = message;
  }
  return out;
}

// ---- Reminders ----
export const reminderSchema = z.object({
  enabled: z.boolean(),
  steps: z
    .array(z.number().int("Use whole days.").min(-60, "Up to 60 days before the due date.").max(365, "Up to 365 days after the due date."))
    .max(8, "Up to 8 reminders per invoice."),
  subject: z.string().trim().min(1, "Enter a subject.").max(150, "Keep the subject under 150 characters."),
  body: z.string().trim().min(1, "Write the message.").max(3000, "Keep the message under 3,000 characters."),
}).superRefine((v, ctx) => {
  if (new Set(v.steps).size !== v.steps.length) ctx.addIssue({ code: "custom", path: ["steps"], message: "Two reminders are on the same day. Remove one." });
  if (v.enabled && v.steps.length === 0) ctx.addIssue({ code: "custom", path: ["steps"], message: "Add at least one reminder, or switch reminders off." });
  if (!/\{number\}/.test(v.subject + v.body)) ctx.addIssue({ code: "custom", path: ["body"], message: "Include {number} so the client knows which invoice this is about." });
});
export type ReminderInput = { enabled: boolean; steps: number[]; subject: string; body: string };

// ---- Staff accounts ----
export const STAFF_ROLES = ["ADMIN", "FINANCE", "VIEWER"] as const;

export const staffSchema = z.object({
  name: z.string().trim().min(1, "Enter the person's name.").max(120, "Keep the name under 120 characters."),
  email: z
    .string()
    .trim()
    .max(254)
    .transform((v) => v.toLowerCase())
    .refine((v) => z.email().safeParse(v).success, "Enter a valid email address."),
  role: z.enum(STAFF_ROLES, "Choose a role."),
});
export type StaffInput = z.input<typeof staffSchema>;

// bcrypt only reads the first 72 bytes, so a longer password would be silently cut short.
export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "Enter your current password."),
    next: z
      .string()
      .min(10, "Use at least 10 characters.")
      .refine((v) => new TextEncoder().encode(v).length <= 72, "Keep it under 72 characters."),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "The two passwords don't match." })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Choose a password you haven't used here before." });
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>;
