'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Download,
  Upload,
  Trash2,
  MapPin,
  Tag,
  Info,
  Plus,
  X,
  Copy,
  ClipboardPaste,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { clearAllTips } from '@/lib/db';
import { MAX_OPTION_LENGTH } from '@/lib/validations';
import { useAuth } from '@/components/auth/AuthGate';
import { buildTransferText, copyText } from '@/lib/transfer';
import { useExport, useImportTips } from '@/hooks/useTips';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import ThemeToggleButton from '@/components/shared/ThemeToggleButton';
import {
  getCustomLocations,
  addCustomLocation,
  removeCustomLocation,
  getCustomTourTypes,
  addCustomTourType,
  removeCustomTourType,
  resetToDefaults,
} from '@/lib/settings';

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Icon className="h-5 w-5 text-muted-foreground" />
        <h2 className="text-lg font-semibold text-card-foreground">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function TagItem({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <div className="flex min-w-0 max-w-full items-center justify-between gap-1 rounded-lg border border-border bg-secondary px-3 py-2">
      <span className="min-w-0 break-words text-sm text-secondary-foreground">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label={`Remove ${label}`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function AddItemRow({
  placeholder,
  onAdd,
}: {
  placeholder: string;
  onAdd: (value: string) => void;
}) {
  const [value, setValue] = useState('');

  const handleSubmit = () => {
    if (!value.trim()) return;
    onAdd(value.trim());
    setValue('');
  };

  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleSubmit();
        }}
        placeholder={placeholder}
        maxLength={MAX_OPTION_LENGTH}
        className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-gray-900 placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      />
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!value.trim()}
        className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Add item"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { exportCSV, exportJSON } = useExport();
  const { importData, importText, loading: importLoading } = useImportTips();
  const { user, signOut } = useAuth();
  const [pasteText, setPasteText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [locations, setLocations] = useState<string[]>([]);
  const [tourTypes, setTourTypes] = useState<string[]>([]);
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [transferText, setTransferText] = useState('');
  const [transferCount, setTransferCount] = useState(0);
  const transferRef = useRef<HTMLTextAreaElement>(null);

  const handleCopyAll = async () => {
    try {
      const { text, count } = await buildTransferText();
      setTransferText(text);
      setTransferCount(count);
      // Let the textarea render so the fallback copy path can select it.
      await new Promise((r) => setTimeout(r, 50));
      const ok = await copyText(text, transferRef.current);
      if (ok) {
        toast.success('Copied', { description: `${count} tips copied. Paste them into the web app's Import.` });
      } else {
        toast.info('Select and copy', { description: 'Tap the box below, Select All, then Copy.' });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to read tips';
      toast.error('Copy failed', { description: message });
    }
  };

  useEffect(() => {
    setLocations(getCustomLocations());
    setTourTypes(getCustomTourTypes());
  }, []);

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext !== 'json' && ext !== 'csv') {
        toast.error('Invalid file', { description: 'Please select a .json or .csv file' });
        return;
      }

      await importData(file);
      setLocations(getCustomLocations());
      setTourTypes(getCustomTourTypes());

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [importData],
  );

  const handlePasteImport = async () => {
    if (!pasteText.trim()) return;
    const result = await importText(pasteText);
    if (result.errors.length === 0) setPasteText('');
    setLocations(getCustomLocations());
    setTourTypes(getCustomTourTypes());
  };

  const handleClearAll = async () => {
    setClearing(true);
    try {
      const count = await clearAllTips();
      toast.success('Data cleared', { description: `${count} tips removed` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to clear data';
      toast.error('Clear failed', { description: message });
    } finally {
      setClearing(false);
      setShowClearDialog(false);
    }
  };

  const handleAddLocation = (name: string) => {
    addCustomLocation(name);
    setLocations(getCustomLocations());
  };

  // Removal asks first; tips already using the name keep it.
  const [pendingRemoval, setPendingRemoval] = useState<{ kind: 'location' | 'tourType'; name: string } | null>(null);

  const confirmRemoval = () => {
    if (!pendingRemoval) return;
    if (pendingRemoval.kind === 'location') {
      removeCustomLocation(pendingRemoval.name);
      setLocations(getCustomLocations());
    } else {
      removeCustomTourType(pendingRemoval.name);
      setTourTypes(getCustomTourTypes());
    }
    setPendingRemoval(null);
  };

  const handleRemoveLocation = (name: string) => setPendingRemoval({ kind: 'location', name });

  const handleAddTourType = (name: string) => {
    addCustomTourType(name);
    setTourTypes(getCustomTourTypes());
  };

  const handleRemoveTourType = (name: string) => setPendingRemoval({ kind: 'tourType', name });

  const handleResetDefaults = () => {
    resetToDefaults();
    setLocations(getCustomLocations());
    setTourTypes(getCustomTourTypes());
    toast.success('Defaults restored', { description: 'Locations and tour types reset to defaults' });
  };

  const appName = process.env.NEXT_PUBLIC_APP_NAME || 'Tip Tracker';
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'jscampbell21@outlook.com';
  const version = '1.0.0';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>

      <section className="space-y-3">
        <p className="text-sm font-medium text-muted-foreground">Appearance</p>
        <ThemeToggleButton />
      </section>

      <SectionCard icon={UserIcon} title="Account">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-sm text-foreground">{user.email ?? 'Signed in'}</span>
          <button
            type="button"
            onClick={() => signOut()}
            className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </SectionCard>

      {/* Section 1: Data Management */}
      <SectionCard icon={Download} title="Data Management">
        <div className="space-y-4">
          {/* Copy for web app */}
          <div>
            <p className="mb-2 text-sm font-medium text-muted-foreground">Backup</p>
            <button
              type="button"
              onClick={handleCopyAll}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Copy className="h-4 w-4" />
              Copy All Data
            </button>
            {transferText && (
              <>
                <textarea
                  ref={transferRef}
                  readOnly
                  value={transferText}
                  onFocus={(e) => e.currentTarget.select()}
                  rows={4}
                  className="mt-2 w-full rounded-lg border border-input bg-background p-2 font-mono text-xs text-gray-900"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {`${transferCount} tips copied.`} Paste it somewhere safe, like a note or an email to yourself.
                </p>
              </>
            )}
          </div>

          {/* Export */}
          <div>
            <p className="mb-2 text-sm font-medium text-muted-foreground">Export Tips</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={exportJSON}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Download className="h-4 w-4" />
                Export as JSON
              </button>
              <button
                type="button"
                onClick={exportCSV}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Download className="h-4 w-4" />
                Export as CSV
              </button>
            </div>
          </div>

          {/* Import */}
          <div>
            <p className="mb-2 text-sm font-medium text-muted-foreground">Import Tips</p>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv"
                onChange={handleFileChange}
                disabled={importLoading}
                className="flex-1 text-sm text-gray-900 file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-foreground file:transition-colors hover:file:bg-primary/90 file:disabled:opacity-50"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Accepts .json or .csv files exported from Tip Tracker
            </p>
          </div>

          {/* Paste import */}
          <div>
            <p className="mb-2 text-sm font-medium text-muted-foreground">Paste Data</p>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste what “Copy All Data” copied in the phone app"
              rows={3}
              className="w-full rounded-lg border border-input bg-background p-2 font-mono text-xs text-gray-900 placeholder:font-sans placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={handlePasteImport}
              disabled={importLoading || !pasteText.trim()}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              <ClipboardPaste className="h-4 w-4" />
              {importLoading ? 'Importing…' : 'Import Pasted Data'}
            </button>
            <p className="mt-1 text-xs text-muted-foreground">
              Importing the same data twice won&apos;t create duplicates.
            </p>
          </div>

          {/* Clear All */}
          <div className="border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setShowClearDialog(true)}
              disabled={clearing}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Clear All Data
            </button>
            <p className="mt-1 text-xs text-muted-foreground">
              This will permanently delete all tips from your account
            </p>
          </div>
        </div>
      </SectionCard>

      {/* Section 2: Custom Locations */}
      <SectionCard icon={MapPin} title="Custom Locations">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {locations.map((loc) => (
              <TagItem
                key={loc}
                label={loc}
                onRemove={() => handleRemoveLocation(loc)}
              />
            ))}
          </div>
          <AddItemRow
            placeholder="Add new location..."
            onAdd={handleAddLocation}
          />
        </div>
      </SectionCard>

      {/* Section 3: Custom Tour Types */}
      <SectionCard icon={Tag} title="Custom Tour Types">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {tourTypes.map((type) => (
              <TagItem
                key={type}
                label={type}
                onRemove={() => handleRemoveTourType(type)}
              />
            ))}
          </div>
          <AddItemRow
            placeholder="Add new tour type..."
            onAdd={handleAddTourType}
          />
          <div className="border-t border-border pt-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="text-sm text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
            >
              Reset to Defaults
            </button>
          </div>
        </div>
      </SectionCard>

      {/* Section 4: About */}
      <SectionCard icon={Info} title="About">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">App</span>
            <span className="font-medium text-foreground">{appName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Version</span>
            <span className="font-medium text-foreground">{version}</span>
          </div>
          {supportEmail && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Support</span>
              <a
                href={`mailto:${supportEmail}`}
                className="text-primary underline underline-offset-2 hover:text-primary/80"
              >
                {supportEmail}
              </a>
            </div>
          )}
          <div className="border-t border-border pt-2 text-center text-xs text-muted-foreground">
            Made with care for my love Ashley Garcia (Soon to be Campbell)
          </div>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={pendingRemoval !== null}
        onClose={() => setPendingRemoval(null)}
        onConfirm={confirmRemoval}
        title={pendingRemoval?.kind === 'location' ? 'Remove location' : 'Remove tour type'}
        message={`Remove "${pendingRemoval?.name ?? ''}" from your list? Tips that already use it keep it, and you can add it back later.`}
        confirmLabel="Remove"
        variant="danger"
      />

      {/* Clear All Confirmation Dialog */}
      <ConfirmDialog
        open={showClearDialog}
        onClose={() => setShowClearDialog(false)}
        onConfirm={handleClearAll}
        title="Clear All Data"
        message="This will permanently delete all tips from your account. This action cannot be undone. Use Copy All Data first to keep a backup."
        confirmLabel="Delete Everything"
        variant="danger"
      />
    </div>
  );
}
