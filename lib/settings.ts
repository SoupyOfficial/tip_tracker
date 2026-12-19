import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firestoreDb } from './firebase';
import { MAX_OPTION_LENGTH } from './validations';

/*
 * Custom locations and tour types are stored on the user's Firestore doc
 * (users/{uid}: { locations, tourTypes }). Reads are synchronous from an
 * in-memory cache that AuthGate fills on sign-in; writes update the cache
 * and are saved to Firestore in the background.
 */

const DEFAULT_LOCATIONS = [
  "Universal Studios Florida & Islands of Adventure",
  "Epic Universe",
  "All Parks",
];

const DEFAULT_TOUR_TYPES = ["Private", "Non-Private"];

interface UserSettings {
  locations: string[];
  tourTypes: string[];
}

let uid: string | null = null;
let cache: UserSettings = { locations: [], tourTypes: [] };

function persist(): void {
  if (!uid) return;
  setDoc(doc(firestoreDb(), 'users', uid), { ...cache }, { merge: true }).catch((err) => {
    console.error('Failed to save settings', err);
  });
}

export async function loadUserSettings(userId: string): Promise<void> {
  uid = userId;
  const snap = await getDoc(doc(firestoreDb(), 'users', userId));
  const data = snap.exists() ? (snap.data() as Partial<UserSettings>) : {};
  cache = {
    locations: Array.isArray(data.locations) ? data.locations : [],
    tourTypes: Array.isArray(data.tourTypes) ? data.tourTypes : [],
  };
}

export function clearUserSettings(): void {
  uid = null;
  cache = { locations: [], tourTypes: [] };
}

export function getCustomLocations(): string[] {
  return cache.locations.length > 0 ? [...cache.locations] : [...DEFAULT_LOCATIONS];
}

export function addCustomLocation(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_OPTION_LENGTH) return null;
  const current = getCustomLocations();
  // "private" and "Private" are the same entry; reuse the one already saved.
  const existing = current.find((item) => item.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;
  cache.locations = [...current, trimmed];
  persist();
  return trimmed;
}

export function removeCustomLocation(name: string): void {
  cache.locations = getCustomLocations().filter((loc) => loc !== name);
  persist();
}

export function getCustomTourTypes(): string[] {
  return cache.tourTypes.length > 0 ? [...cache.tourTypes] : [...DEFAULT_TOUR_TYPES];
}

export function addCustomTourType(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_OPTION_LENGTH) return null;
  const current = getCustomTourTypes();
  // "private" and "Private" are the same entry; reuse the one already saved.
  const existing = current.find((item) => item.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;
  cache.tourTypes = [...current, trimmed];
  persist();
  return trimmed;
}

export function removeCustomTourType(name: string): void {
  cache.tourTypes = getCustomTourTypes().filter((type) => type !== name);
  persist();
}

/** Adds any options from imported data that the lists don't have yet. */
export function mergeOptions(options: { locations?: string[]; tourTypes?: string[] }): void {
  const add = (current: string[], extra: string[] = []) => {
    const out = [...current];
    for (const v of extra) {
      const t = typeof v === 'string' ? v.trim() : '';
      if (t && t.length <= MAX_OPTION_LENGTH && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
    }
    return out;
  };
  cache.locations = add(getCustomLocations(), options.locations);
  cache.tourTypes = add(getCustomTourTypes(), options.tourTypes);
  persist();
}

export function resetToDefaults(): void {
  cache = { locations: [], tourTypes: [] };
  persist();
}
