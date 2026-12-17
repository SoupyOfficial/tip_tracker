import { getAllTips } from './db';
import { getCustomLocations, getCustomTourTypes } from './settings';
import type { TipEntry } from './types';

/**
 * Transfer format for moving data out of the on-device app.
 * The web app's "Paste data" import accepts this, or a plain array of tips.
 */
export interface TipTransfer {
  app: 'tip-tracker';
  version: 1;
  exportedAt: string;
  tips: TipEntry[];
  settings: {
    locations: string[];
    tourTypes: string[];
  };
}

export async function buildTransferText(): Promise<{ text: string; count: number }> {
  const tips = await getAllTips();
  const payload: TipTransfer = {
    app: 'tip-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    tips,
    settings: {
      locations: getCustomLocations(),
      tourTypes: getCustomTourTypes(),
    },
  };
  return { text: JSON.stringify(payload), count: tips.length };
}

/** Tries the async clipboard API, then the legacy execCommand path. */
export async function copyText(text: string, fallbackEl?: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  if (fallbackEl) {
    fallbackEl.focus();
    fallbackEl.select();
    fallbackEl.setSelectionRange(0, text.length);
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
  return false;
}
