import { z } from "zod";

export const MAX_TIP_AMOUNT = 100000;
/** Longest custom tour type or location name. */
export const MAX_OPTION_LENGTH = 40;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

/**
 * Strict dollar-amount parsing for text a person typed: digits with an optional
 * period and up to two decimals. No exponents, commas, symbols or trailing text.
 */
export function parseAmountInput(raw: string): { value: number } | { error: string } {
  const text = raw.trim();
  if (!text) return { error: "Tip amount is required" };
  if (/^\d+,\d{1,2}$/.test(text)) return { error: "Use a period for cents, like 20.50" };
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(text)) {
    return { error: "Enter an amount like 20 or 20.50 (numbers only)" };
  }
  const value = Number(text);
  if (value < 0.01) return { error: "Tip amount must be at least $0.01" };
  if (value > MAX_TIP_AMOUNT) return { error: "Tip amount cannot exceed $100,000" };
  return { value };
}

const paymentMethods = ["Cash", "Credit Card", "Venmo", "Zelle", "PayPal"] as const;
export const TipEntryFormSchema = z.object({
  date: z
    .string({
      error: (issue) =>
        issue.input === undefined ? "Date is required" : "Invalid date",
    })
    .refine(isValidDateString, {
      error: (issue) => (issue.input === "" ? "Date is required" : "Enter a valid date"),
    }),

  amount: z
    .number({
      error: (issue) =>
        issue.input === undefined
          ? "Tip amount is required"
          : "Tip amount must be a number",
    })
    .min(0.01, { error: "Tip amount must be at least $0.01" })
    .max(MAX_TIP_AMOUNT, { error: "Tip amount cannot exceed $100,000" }),

  tourType: z.string({
    error: "Tour type is required",
  }).min(1, { error: "Tour type is required" }),

  guestCount: z
    .number({ error: "Guest count must be a whole number" })
    .int("Guest count must be a whole number")
    .min(1, "Must have at least 1 guest")
    .max(100, "Guest count cannot exceed 100")
    .nullish(),

  rating: z
    .number()
    .int("Rating must be a whole number")
    .min(1, "Rating must be between 1 and 5")
    .max(5, "Rating must be between 1 and 5")
    .nullish(),

  notes: z
    .string()
    .max(500, { error: "Notes cannot exceed 500 characters" })
    .optional(),

  name: z
    .string()
    .max(100, { error: "Name cannot exceed 100 characters" })
    .optional(),

  currency: z.literal("USD").default("USD"),

  paymentMethod: z.enum(paymentMethods, {
    error: "Please select a valid payment method",
  }),

  location: z.string({
    error: "Location is required",
  }).min(1, { error: "Location is required" }).default("Universal Studios Florida & Islands of Adventure"),

});

export type TipEntryFormValues = z.infer<typeof TipEntryFormSchema>;
