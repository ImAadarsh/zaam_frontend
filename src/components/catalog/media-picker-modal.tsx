'use client';

/**
 * Shopify-style Add media modal: Upload/Drop + Select from library.
 * Library = org-scoped product_media images via GET /api/catalog/media?type=image.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { listProductMedia } from '@/lib/api';
import { MediaThumb } from '@/components/catalog/media-preview';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];

export type LibraryMediaItem = {
  id: string;
  url: string;
  filename?: string | null;
  altText?: string | null;
  catalogItemId?: string;
  catalogItemName?: string;
};

type Tab = 'upload' | 'library';

export function MediaPickerModal({
  open,
  onClose,
  onConfirm,
  excludeIds = [],
  excludeUrls = []
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (result: { files: File[]; library: LibraryMediaItem[] }) => void;
  /** Already attached media ids (skip in library). */
  excludeIds?: string[];
  /** Already attached / pending urls (skip duplicates). */
  excludeUrls?: string[];
}) {
  const [tab, setTab] = useState<Tab>('upload');
  const [dragOver, setDragOver] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [library, setLibrary] = useState<LibraryMediaItem[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const excludeIdSet = useMemo(() => new Set(excludeIds.map(String)), [excludeIds]);
  const excludeUrlSet = useMemo(
    () => new Set(excludeUrls.map((u) => u.trim()).filter(Boolean)),
    [excludeUrls]
  );

  const reset = useCallback(() => {
    setTab('upload');
    setDragOver(false);
    setStagedFiles([]);
    setSelectedIds(new Set());
    setSearch('');
  }, []);

  useEffect(() => {
    if (!open) {
      reset();
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingLibrary(true);
      try {
        const { data } = await listProductMedia({ type: 'image' });
        if (cancelled) return;
        const rows = (data || [])
          .filter((m: any) => m?.url && !excludeIdSet.has(String(m.id)))
          .filter((m: any) => !excludeUrlSet.has(String(m.url)))
          // Deduplicate by URL so the same file on many products shows once.
          .reduce((acc: LibraryMediaItem[], m: any) => {
            if (acc.some((x) => x.url === m.url)) return acc;
            acc.push({
              id: String(m.id),
              url: m.url,
              filename: m.filename ?? null,
              altText: m.altText ?? null,
              catalogItemId: m.catalogItem?.id ? String(m.catalogItem.id) : undefined,
              catalogItemName: m.catalogItem?.name || undefined
            });
            return acc;
          }, []);
        setLibrary(rows);
      } catch {
        if (!cancelled) {
          setLibrary([]);
          toast.error('Could not load media library');
        }
      } finally {
        if (!cancelled) setLoadingLibrary(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, excludeIdSet, excludeUrlSet, reset]);

  function addFiles(list: FileList | File[]) {
    const next = Array.from(list).filter((f) => {
      if (!ALLOWED_IMAGE_TYPES.includes(f.type)) {
        toast.error(`${f.name}: use JPEG, PNG, WebP, GIF, or SVG`);
        return false;
      }
      return true;
    });
    if (!next.length) return;
    setStagedFiles((prev) => [...prev, ...next]);
  }

  const filteredLibrary = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return library;
    return library.filter(
      (m) =>
        (m.filename || '').toLowerCase().includes(q) ||
        (m.altText || '').toLowerCase().includes(q) ||
        (m.catalogItemName || '').toLowerCase().includes(q)
    );
  }, [library, search]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDone() {
    const libraryPicks = library.filter((m) => selectedIds.has(m.id));
    if (!stagedFiles.length && !libraryPicks.length) {
      toast.error('Select or upload at least one image');
      return;
    }
    onConfirm({ files: stagedFiles, library: libraryPicks });
    onClose();
  }

  if (!open) return null;

  const selectedCount = selectedIds.size + stagedFiles.length;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Add media"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/60 bg-muted/40 px-5 py-3.5 backdrop-blur-sm">
          <h2 className="text-base font-semibold tracking-tight">Add media</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-border px-5 pt-3">
          {(
            [
              { id: 'upload' as const, label: 'Upload' },
              { id: 'library' as const, label: 'Select from library' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 px-3 pb-2.5 text-sm font-medium transition ${
                tab === t.id
                  ? 'border-zaam-500 text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'upload' ? (
            <div className="space-y-4">
              <div
                className={`flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
                  dragOver
                    ? 'border-zaam-500 bg-zaam-500/10'
                    : 'border-border bg-muted/20 hover:border-zaam-500/50 hover:bg-muted/40'
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zaam-500/15 text-zaam-500">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium">Drag and drop images here</p>
                <p className="text-xs text-muted-foreground">or click to browse · JPEG, PNG, WebP, GIF, SVG</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {stagedFiles.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Ready to add ({stagedFiles.length})
                  </p>
                  <ul className="space-y-1.5">
                    {stagedFiles.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm"
                      >
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                          onClick={() => setStagedFiles((prev) => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Remove ${f.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <input
                className="input w-full"
                placeholder="Search by filename or product…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {loadingLibrary ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading library…
                </div>
              ) : filteredLibrary.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                  <ImageIcon className="h-8 w-8 opacity-50" />
                  <p>No images in your organisation library yet.</p>
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setTab('upload')}
                  >
                    Upload new images
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {filteredLibrary.map((m) => {
                    const selected = selectedIds.has(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleSelect(m.id)}
                        className={`group relative overflow-hidden rounded-lg border text-left transition ${
                          selected
                            ? 'border-zaam-500 ring-2 ring-zaam-500/40'
                            : 'border-border hover:border-zaam-500/50'
                        }`}
                      >
                        <MediaThumb url={m.url} className="aspect-square h-auto w-full rounded-none border-0" />
                        <span
                          className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                            selected
                              ? 'bg-zaam-500 text-white'
                              : 'bg-black/50 text-white opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {selected ? '✓' : '+'}
                        </span>
                        {(m.filename || m.catalogItemName) && (
                          <span className="block truncate bg-muted/80 px-1.5 py-1 text-[10px] text-muted-foreground">
                            {m.filename || m.catalogItemName}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-5 py-3">
          <p className="text-xs text-muted-foreground">
            {selectedCount ? `${selectedCount} selected` : 'Nothing selected'}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!selectedCount}
              onClick={handleDone}
            >
              Add {selectedCount ? `(${selectedCount})` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
