"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { TipEntryFormSchema, parseAmountInput, MAX_OPTION_LENGTH } from "@/lib/validations";
import type { TipEntryFormValues } from "@/lib/validations";
import type { TipEntry, TourType, PaymentMethod, Location } from "@/lib/types";
import { getCustomLocations, getCustomTourTypes, addCustomLocation, addCustomTourType } from "@/lib/settings";

const paymentMethods: PaymentMethod[] = ["Cash", "Credit Card", "Venmo", "Zelle", "PayPal"];

const STORAGE_KEY_LAST_TOUR = "tip_tracker_last_tour";
const STORAGE_KEY_LAST_LOCATION = "tip_tracker_last_location";

function getStoredDefault<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getTodayString(): string {
  // Local calendar date; toISOString() is UTC and gives tomorrow's date on US evenings.
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

interface TipEntryFormProps {
  initialData?: TipEntry | null;
  onSubmit: (values: TipEntryFormValues) => Promise<void>;
  onCancel?: () => void;
  defaultQuickAdd?: boolean;
}

export default function TipEntryForm({
  initialData,
  onSubmit,
  onCancel,
  defaultQuickAdd = true,
}: TipEntryFormProps) {
  const isEdit = !!initialData;

  const [quickAdd, setQuickAdd] = useState(!isEdit && defaultQuickAdd);
  const [submitting, setSubmitting] = useState(false);
  // State updates are async, so a ref is what actually stops a rapid second click.
  const submittingRef = useRef(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [date, setDate] = useState(initialData?.date ?? getTodayString());
  const [amount, setAmount] = useState(initialData?.amount?.toString() ?? "");
  const [name, setName] = useState(initialData?.name ?? "");
  const [tourType, setTourType] = useState<TourType>(
    initialData?.tourType ?? getStoredDefault<TourType>(STORAGE_KEY_LAST_TOUR, "Private")
  );
  // New tips start at 1 guest / 4 stars; edits keep the saved values (including none).
  const [guestCount, setGuestCount] = useState(
    isEdit ? initialData?.guestCount?.toString() ?? "" : "1"
  );
  const [rating, setRating] = useState(isEdit ? initialData?.rating?.toString() ?? "" : "4");
  const [notes, setNotes] = useState(initialData?.notes ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initialData?.paymentMethod ?? "Cash"
  );
  const [location, setLocation] = useState<Location>(
    initialData?.location ?? getStoredDefault<Location>(STORAGE_KEY_LAST_LOCATION, "Universal")
  );
  const [tourTypes, setTourTypes] = useState<string[]>(getCustomTourTypes);
  const [locations, setLocations] = useState<string[]>(getCustomLocations);

  useEffect(() => {
    setQuickAdd(!isEdit && defaultQuickAdd)
  }, [defaultQuickAdd, isEdit])

  useEffect(() => {
    setTourTypes(getCustomTourTypes());
    setLocations(getCustomLocations());
  }, []);

  useEffect(() => {
    if (!isEdit && typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY_LAST_TOUR, JSON.stringify(tourType));
        localStorage.setItem(STORAGE_KEY_LAST_LOCATION, JSON.stringify(location));
      } catch {
        // localStorage unavailable
      }
    }
  }, [tourType, location, isEdit]);

  const clearErrors = useCallback(() => {
    setGeneralError(null);
    setFieldErrors({});
  }, []);

  // window.prompt() throws in embedded browsers and home-screen web apps, so "+" opens an inline input.
  const [adding, setAdding] = useState<"tour" | "location" | null>(null);
  const [draft, setDraft] = useState("");

  const startAdding = (kind: "tour" | "location") => {
    setDraft("");
    setAdding(kind);
  };

  const commitAdding = () => {
    const value = draft.trim();
    if (adding && value) {
      if (adding === "tour") {
        const saved = addCustomTourType(value);
        setTourTypes(getCustomTourTypes());
        if (saved) setTourType(saved);
      } else {
        const saved = addCustomLocation(value);
        setLocations(getCustomLocations());
        if (saved) setLocation(saved);
      }
    }
    setAdding(null);
  };

  const renderAddControl = (kind: "tour" | "location", label: string, pill: boolean) => {
    if (adding !== kind) {
      return (
        <button
          type="button"
          onClick={() => startAdding(kind)}
          className={
            pill
              ? "min-h-11 rounded-full px-3 py-2 text-sm font-medium bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors"
              : "min-h-11 min-w-11 rounded-lg border border-gray-300 bg-gray-100 px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-200 transition-colors"
          }
          title={label}
          aria-label={label}
        >
          +
        </button>
      );
    }
    return (
      <span className="flex items-center gap-2">
        <input
          autoFocus
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the item; it must not submit the surrounding tip form.
            if (e.key === "Enter") {
              e.preventDefault();
              commitAdding();
            } else if (e.key === "Escape") {
              setAdding(null);
            }
          }}
          maxLength={MAX_OPTION_LENGTH}
          placeholder={kind === "tour" ? "New tour type" : "New location"}
          aria-label={label}
          className="min-h-11 w-44 rounded-full border border-gray-300 bg-white px-4 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        />
        <button
          type="button"
          onClick={commitAdding}
          className="min-h-11 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Add
        </button>
        <button
          type="button"
          onClick={() => setAdding(null)}
          className="min-h-11 rounded-full bg-gray-100 px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-200"
        >
          Cancel
        </button>
      </span>
    );
  };

  const submit = async (e: React.FormEvent, quick: boolean) => {
    e.preventDefault();
    if (submittingRef.current) return;
    clearErrors();

    const amountResult = parseAmountInput(amount);
    const data: Record<string, unknown> = {
      date,
      amount: "value" in amountResult ? amountResult.value : NaN,
      tourType,
      paymentMethod,
      location,
      guestCount: null,
      rating: null,
    };
    if (!quick) {
      const guests = guestCount.trim();
      data.guestCount = guests && /^\d+$/.test(guests) ? parseInt(guests, 10) : guests ? NaN : null;
      data.rating = rating ? parseInt(rating, 10) : null;
    }
    if (name.trim()) data.name = name.trim();
    if (notes.trim()) data.notes = notes.trim();

    const result = TipEntryFormSchema.safeParse(data);
    const errors: Record<string, string> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const path = issue.path[0]?.toString();
        if (path && !errors[path]) errors[path] = issue.message;
      }
    }
    // The strict parser's wording is clearer than the schema's generic "must be a number".
    if ("error" in amountResult) errors.amount = amountResult.error;

    if (!result.success || Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGeneralError("Please fix the errors below and try again.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit(result.data);
      setName("");
    } catch {
      setGeneralError("Failed to save tip. Please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // The tip's own value stays selectable even if it was later removed from the lists.
  const tourOptions = tourTypes.includes(tourType) ? tourTypes : [...tourTypes, tourType];
  const locationOptions = locations.includes(location) ? locations : [...locations, location];

  return (
    <form onSubmit={(e) => submit(e, quickAdd)} className="space-y-4">
      {/* General error banner */}
      {generalError && (
        <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm text-red-700 dark:text-red-400">
          {generalError}
        </div>
      )}

      {quickAdd ? (
        /* Quick Add Mode */
        <div className="space-y-4">
          {fieldErrors.date && (
            <p className="text-sm text-red-600">{fieldErrors.date}</p>
          )}
          {/* Amount - large input */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Tip Amount
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400">
                $
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-gray-300 bg-white py-4 pl-8 pr-4 text-3xl font-semibold text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>
            {fieldErrors.amount && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.amount}</p>
            )}
          </div>

          {/* Guest Name - text input */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Guest Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Guest name (optional)"
              maxLength={100}
              className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-lg text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.name}</p>
            )}
          </div>

          {/* Tour Type - pill buttons */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Tour Type
            </label>
            <div className="flex flex-wrap gap-2">
              {tourOptions.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTourType(type)}
                  className={`min-h-11 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    tourType === type
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {type}
                </button>
              ))}
              {renderAddControl("tour", "Add custom tour type", true)}
            </div>
            {fieldErrors.tourType && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.tourType}</p>
            )}
          </div>

          {/* Location - pill buttons */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Location
            </label>
            <div className="flex flex-wrap gap-2">
              {locationOptions.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocation(loc)}
                  className={`min-h-11 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    location === loc
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {loc}
                </button>
              ))}
              {renderAddControl("location", "Add custom location", true)}
            </div>
            {fieldErrors.location && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.location}</p>
            )}
          </div>

          {/* Save button */}
          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-4 text-lg font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              "Saving..."
            ) : (
              <>
                <span>$</span>
                <span>Save Tip</span>
              </>
            )}
          </button>
        </div>
      ) : (
        /* Full Form Mode */
        <div className="space-y-4">
          {/* Date */}
          <div>
            <label htmlFor="date" className="mb-1 block text-sm font-medium text-gray-700">
              Date
            </label>
            <input
              id="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
            {fieldErrors.date && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.date}</p>
            )}
          </div>

          {/* Amount */}
          <div>
            <label htmlFor="amount" className="mb-1 block text-sm font-medium text-gray-700">
              Tip Amount
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400">
                $
              </span>
              <input
                id="amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-8 pr-3 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>
            {fieldErrors.amount && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.amount}</p>
            )}
          </div>

          {/* Guest Name */}
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-gray-700">
              Guest Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Guest name (optional)"
              maxLength={100}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.name}</p>
            )}
          </div>

          {/* Tour Type */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Tour Type
            </label>
            <div className="flex flex-wrap gap-2">
              {tourOptions.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTourType(type)}
                  className={`min-h-11 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    tourType === type
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {type}
                </button>
              ))}
              {renderAddControl("tour", "Add custom tour type", true)}
            </div>
            {fieldErrors.tourType && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.tourType}</p>
            )}
          </div>

          {/* Guest Count */}
          <div>
            <label htmlFor="guestCount" className="mb-1 block text-sm font-medium text-gray-700">
              Guest Count
            </label>
            <input
              id="guestCount"
              type="text"
              inputMode="numeric"
              value={guestCount}
              onChange={(e) => setGuestCount(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
            {fieldErrors.guestCount && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.guestCount}</p>
            )}
          </div>

          {/* Rating */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Rating <span className="font-normal text-gray-400">(tap the selected star again to clear)</span>
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(rating === star.toString() ? "" : star.toString())}
                  aria-pressed={rating === star.toString()}
                  className={`h-11 w-11 rounded-lg text-lg font-semibold transition-colors ${
                    parseInt(rating, 10) >= star
                      ? "bg-yellow-400 text-yellow-900"
                      : "bg-gray-100 text-gray-400 hover:bg-gray-200"
                  }`}
                >
                  {star}
                </button>
              ))}
            </div>
            {fieldErrors.rating && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.rating}</p>
            )}
          </div>

          {/* Payment Method */}
          <div>
            <label htmlFor="paymentMethod" className="mb-1 block text-sm font-medium text-gray-700">
              Payment Method
            </label>
            <select
              id="paymentMethod"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            >
              {paymentMethods.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
            {fieldErrors.paymentMethod && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.paymentMethod}</p>
            )}
          </div>

          {/* Location */}
          <div>
            <label htmlFor="location" className="mb-1 block text-sm font-medium text-gray-700">
              Location
            </label>
            <div className="flex gap-2">
              <select
                id="location"
                value={location}
                onChange={(e) => setLocation(e.target.value as Location)}
                className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              >
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              {renderAddControl("location", "Add custom location", false)}
            </div>
            {fieldErrors.location && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.location}</p>
            )}
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="notes" className="mb-1 block text-sm font-medium text-gray-700">
              Notes (optional)
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              maxLength={500}
            />
            {fieldErrors.notes && (
              <p className="mt-1 text-sm text-red-600">{fieldErrors.notes}</p>
            )}
          </div>

          {/* Submit / Cancel */}
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                "Saving..."
              ) : (
                <>
                  <span>$</span>
                  <span>{isEdit ? "Update Tip" : "Save Tip"}</span>
                </>
              )}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-gray-300 bg-white px-6 py-3 font-semibold text-gray-700 transition-colors hover:bg-gray-50"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
