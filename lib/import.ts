import { parse, isValid, format } from 'date-fns';
import { putTip, getExistingTipIds } from './db';
import { mergeOptions } from './settings';
import { isValidDateString, parseAmountInput, MAX_TIP_AMOUNT } from './validations';
import type { TipEntry, TourType, PaymentMethod, Location, Rating } from './types';

const VALID_PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Credit Card', 'Venmo', 'Zelle', 'PayPal'];
const VALID_RATINGS: Rating[] = [1, 2, 3, 4, 5];

function parseDate(value: unknown): { date: string | null; error: string | null } {
  if (typeof value !== 'string') return { date: null, error: `Invalid date: ${String(value)}` };

  const trimmed = value.trim();
  if (!trimmed) return { date: null, error: 'Date is empty' };

  // A plain YYYY-MM-DD is taken as written; going through Date/UTC can shift it a day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidDateString(trimmed)
      ? { date: trimmed, error: null }
      : { date: null, error: `Invalid date: ${trimmed}` };
  }

  // MM/DD/YYYY
  const slashDate = parse(trimmed, 'MM/dd/yyyy', new Date());
  if (isValid(slashDate)) return { date: format(slashDate, 'yyyy-MM-dd'), error: null };

  // Full timestamps (e.g. 2026-12-18T20:24:00-05:00): use the local calendar day.
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const stamp = new Date(trimmed);
    if (isValid(stamp)) return { date: format(stamp, 'yyyy-MM-dd'), error: null };
  }

  return { date: null, error: `Unrecognized date format: ${trimmed}` };
}

function parseFreeText(value: unknown, field: string): { value: string | null; error: string | null } {
  if (value === null || value === undefined) return { value: '', error: null };
  if (typeof value !== 'string') return { value: null, error: `Invalid ${field}: ${String(value)}` };
  return { value: value.trim(), error: null };
}

function parseTourType(value: unknown): { tourType: TourType | null; error: string | null } {
  // Custom tour types are allowed; only a missing value is an error.
  const r = parseFreeText(value, 'tourType');
  if (r.error) return { tourType: null, error: r.error };
  if (!r.value) return { tourType: null, error: 'tourType is empty' };
  return { tourType: r.value, error: null };
}

function parsePaymentMethod(value: unknown): { paymentMethod: PaymentMethod | null; error: string | null } {
  const r = parseFreeText(value, 'paymentMethod');
  if (r.error) return { paymentMethod: null, error: r.error };
  const known = VALID_PAYMENT_METHODS.find((m) => m.toLowerCase() === r.value!.toLowerCase());
  return { paymentMethod: (known ?? r.value) as PaymentMethod, error: null };
}

function parseLocation(value: unknown): { location: Location | null; error: string | null } {
  // Custom locations are allowed and kept as-is.
  const r = parseFreeText(value, 'location');
  if (r.error) return { location: null, error: r.error };
  return { location: r.value as Location, error: null };
}

function parseRating(value: unknown): { rating: Rating | null; error: string | null } {
  const num = typeof value === 'string' ? parseInt(value.trim(), 10) : typeof value === 'number' ? Math.round(value) : null;
  if (num === null || isNaN(num)) return { rating: null, error: `Invalid rating: ${String(value)}` };
  if (!VALID_RATINGS.includes(num as Rating)) {
    return { rating: null, error: `Invalid rating: ${value}. Must be 1-5` };
  }
  return { rating: num as Rating, error: null };
}

function parsePositiveInt(value: unknown, fieldName: string): { num: number | null; error: string | null } {
  const num = typeof value === 'string' ? parseInt(value.trim(), 10) : typeof value === 'number' ? Math.round(value) : null;
  if (num === null || isNaN(num)) return { num: null, error: `Invalid ${fieldName}: ${String(value)}` };
  if (num < 0) return { num: null, error: `${fieldName} must be non-negative: ${value}` };
  return { num, error: null };
}

function parseAmount(value: unknown): { amount: number | null; error: string | null } {
  // Same rules as the Add form: at least $0.01, at most $100,000, no exponents or stray text.
  if (typeof value === 'string') {
    const r = parseAmountInput(value);
    return 'value' in r
      ? { amount: r.value, error: null }
      : { amount: null, error: `Invalid amount "${value}": ${r.error}` };
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { amount: null, error: `Invalid amount: ${String(value)}` };
  }
  const amount = Math.round(value * 100) / 100;
  if (amount < 0.01) return { amount: null, error: `Amount must be at least $0.01: ${value}` };
  if (amount > MAX_TIP_AMOUNT) return { amount: null, error: `Amount cannot exceed $100,000: ${value}` };
  return { amount, error: null };
}

function normalizeTipObject(obj: Record<string, unknown>, index: number): { tip: TipEntry | null; error: string | null } {
  const errors: string[] = [];

  const dateResult = parseDate(obj.date);
  if (dateResult.error) errors.push(dateResult.error);

  const amountResult = parseAmount(obj.amount);
  if (amountResult.error) errors.push(amountResult.error);

  const tourTypeResult = parseTourType(obj.tourType);
  if (tourTypeResult.error) errors.push(tourTypeResult.error);

  const guestValue = obj.guestCount;
  const guestResult =
    guestValue === null || guestValue === undefined || (typeof guestValue === 'string' && guestValue.trim() === '')
      ? { num: null as number | null, error: null as string | null }
      : parsePositiveInt(guestValue, 'guestCount');
  if (guestResult.error) errors.push(guestResult.error);

  const ratingValue = obj.rating;
  const ratingResult =
    ratingValue === null || ratingValue === undefined || (typeof ratingValue === 'string' && ratingValue.trim() === '')
      ? { rating: null as Rating | null, error: null as string | null }
      : parseRating(ratingValue);
  if (ratingResult.error) errors.push(ratingResult.error);

  const paymentResult = parsePaymentMethod(obj.paymentMethod);
  if (paymentResult.error) errors.push(paymentResult.error);

  const locationResult = parseLocation(obj.location);
  if (locationResult.error) errors.push(locationResult.error);

  if (errors.length > 0) {
    return { tip: null, error: `Row ${index + 1}: ${errors.join('; ')}` };
  }

  return {
    tip: {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : crypto.randomUUID(),
      date: dateResult.date!,
      amount: amountResult.amount!,
      tourType: tourTypeResult.tourType!,
      guestCount: guestResult.num ?? null,
      rating: ratingResult.rating ?? null,
      notes: typeof obj.notes === 'string' && obj.notes !== '' ? obj.notes : undefined,
      name: typeof obj.name === 'string' && obj.name !== '' ? obj.name : undefined,
      currency: 'USD',
      paymentMethod: paymentResult.paymentMethod!,
      location: locationResult.location!,
      createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString(),
    },
    error: null,
  };
}

export function parseTipJSON(jsonString: string): TipEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error('Invalid JSON: unable to parse input string');
  }

  const items: unknown[] = Array.isArray(parsed)
    ? parsed
    : isTransfer(parsed)
      ? parsed.tips
      : [parsed];
  const result = validateTipImport(items);
  if (result.errors.length > 0) {
    throw new Error(`Validation errors: ${result.errors.join('; ')}`);
  }
  return result.valid;
}

export function parseTipCSV(csvString: string): TipEntry[] {
  const lines = csvString.trim().split(/\r?\n/);
  if (lines.length === 0) {
    throw new Error('CSV is empty');
  }

  const headers = parseCSVLine(lines[0]).map((h) => h.trim().toLowerCase());

  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const values = parseCSVLine(lines[i]);
    const row: Record<string, unknown> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = j < values.length ? values[j] : '';
    }
    rows.push(row);
  }

  const result = validateTipImport(rows);
  if (result.errors.length > 0) {
    throw new Error(`CSV validation errors: ${result.errors.join('; ')}`);
  }
  return result.valid;
}

function parseCSVLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        fields.push(current);
        current = '';
      } else {
        current += char;
      }
    }
  }
  fields.push(current);
  return fields;
}

export function validateTipImport(tips: unknown[]): { valid: TipEntry[]; errors: string[] } {
  const valid: TipEntry[] = [];
  const errors: string[] = [];

  for (let i = 0; i < tips.length; i++) {
    const item = tips[i];
    if (item === null || item === undefined || typeof item !== 'object') {
      errors.push(`Row ${i + 1}: Entry must be an object`);
      continue;
    }

    const result = normalizeTipObject(item as Record<string, unknown>, i);
    if (result.error) {
      errors.push(result.error);
    } else if (result.tip) {
      valid.push(result.tip);
    }
  }

  return { valid, errors };
}

export async function importTips(
  tips: TipEntry[],
  settings?: { locations?: string[]; tourTypes?: string[] },
): Promise<{ imported: number; skipped: number; errors: string[] }> {
  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];
  // Tips keep their original ids, so a tip already in the account (from an
  // earlier import of the same data) is skipped instead of duplicated.
  const existing = await getExistingTipIds();

  for (const tip of tips) {
    if (existing.has(tip.id)) {
      skipped++;
      continue;
    }
    try {
      await putTip(tip);
      existing.add(tip.id);
      imported++;
    } catch (err) {
      errors.push(`Failed to import tip on ${tip.date}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  mergeOptions({
    locations: [...(settings?.locations ?? []), ...tips.map((t) => t.location)],
    tourTypes: [...(settings?.tourTypes ?? []), ...tips.map((t) => t.tourType)],
  });

  return { imported, skipped, errors };
}

interface TransferPayload {
  app: string;
  tips: unknown[];
  settings?: { locations?: string[]; tourTypes?: string[] };
}

function isTransfer(value: unknown): value is TransferPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as TransferPayload).tips)
  );
}

/** Reads the settings block from a "Copy All Data" payload, if present. */
export function parseTransferSettings(text: string): { locations?: string[]; tourTypes?: string[] } | undefined {
  try {
    const parsed = JSON.parse(text);
    if (isTransfer(parsed) && parsed.settings) {
      const pick = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
      return { locations: pick(parsed.settings.locations), tourTypes: pick(parsed.settings.tourTypes) };
    }
  } catch {
    // not JSON; no settings
  }
  return undefined;
}
