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
