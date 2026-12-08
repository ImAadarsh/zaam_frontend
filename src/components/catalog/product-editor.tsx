'use client';

/**
 * Shopify-inspired single-page product create/edit.
 * Left: title, media, category, price, inventory, shipping, variants.
 * Right: status, publishing, organization (Zaam classifications + extras).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChannelPricingCard, type PendingChannelOverrideMap } from './channel-pricing-card';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  Star,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  createCatalogItemWithVariants,
  updateCatalogItem,
  createVariant,
  updateVariant,
  deleteVariant,
  getCatalogItem,
  listVariants,
  listVariantGroups,
  saveItemChannelPricing,
  createVariantGroup,
  updateVariantGroup,
  deleteVariantGroup,
  listOrganizations,
  listBusinessUnits,
  listTaxCodes,
  listWarehouses,
  listProductMedia,
  createProductMedia,
  deleteProductMedia,
  listClassifications,
  createClassification,
  listCountries,
  createCountry,
  listComplianceDocuments,
  createComplianceDocument,
  type CatalogClassification,
  type CatalogClassificationType,
  type CatalogCountry,
  type CreateCatalogVariantRow
} from '@/lib/api';
import { useSession } from '@/hooks/use-session';
import { SearchableSelect } from '@/components/searchable-select';
import { MediaThumb } from '@/components/catalog/media-preview';
import {
  MediaPickerModal,
  type LibraryMediaItem
} from '@/components/catalog/media-picker-modal';

const CURRENCY_OPTIONS = ['GBP', 'EUR', 'USD', 'AED', 'AUD', 'CAD', 'CHF', 'INR', 'NZD', 'SAR', 'ZAR'];
const MAX_OPTIONS = 3;

type ClassificationOption = { id: string; name: string };
type ClassificationBuckets = {
  category: ClassificationOption[];
  sub_category: ClassificationOption[];
  brand: ClassificationOption[];
  uom: ClassificationOption[];
  pack_size: ClassificationOption[];
};

type OptionAxis = { name: string; values: string[] };

type DraftVariant = {
  /** Existing DB id when editing; temp client key when creating. */
  key: string;
  id?: string;
  variantSku: string;
  name: string;
  option1Name: string;
  option1Value: string;
  option2Name: string;
  option2Value: string;
  option3Name: string;
  option3Value: string;
  sellingPrice: string;
  costPrice: string;
  barcode: string;
  autoGenerateBarcode: boolean;
  openingQuantity: string;
  status: 'active' | 'inactive' | 'discontinued';
};

type DraftVariantGroup = {
  key: string;
  id?: string;
  variantKey: string;
  variantId?: string;
  name: string;
  groupSku: string;
  quantity: string;
  unitPrice: string;
  totalPrice: string;
  status: 'active' | 'inactive';
};

type ProductCore = {
  organizationId: string;
  businessUnitId: string;
  sku: string;
  name: string;
  description: string;
  longDescription: string;
  categoryId: string;
  subCategoryId: string;
  brandId: string;
  manufacturer: string;
  uomId: string;
  packSizeId: string;
  currency: string;
  taxCodeId: string;
  supplierSku: string;
  leadTimeDays: string;
  remarks: string;
  hsCode: string;
  countryOfOriginId: string;
  status: 'active' | 'inactive' | 'discontinued';
  isImpulse: boolean;
  // Shared defaults applied to new variants / simple product
  sellingPrice: string;
  compareAtPrice: string;
  costPrice: string;
  barcode: string;
  trackInventory: boolean;
  openingQuantity: string;
  warehouseId: string;
  weightValue: string;
  weightUnit: 'g' | 'kg' | 'lb' | 'oz';
  lengthValue: string;
  widthValue: string;
  heightValue: string;
  dimensionUnit: 'cm' | 'm' | 'in' | 'ft';
};

function fmtPrice2(val: unknown): string {
  if (val == null || val === '') return '';
  const n = Number(val);
  if (!Number.isFinite(n)) return '';
  return Number(n.toFixed(2)).toString();
}

function generateAutoProductSku(title: string): string {
  const base = title
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return base ? `${base}-${suffix}` : `PRD-${suffix}`;
}

function distributeQuantity(rows: DraftVariant[], totalQtyStr: string): DraftVariant[] {
  if (!rows.length || totalQtyStr.trim() === '') return rows;
  const total = Math.max(0, Math.floor(Number(totalQtyStr) || 0));
  const base = Math.floor(total / rows.length);
  const rem = total % rows.length;
  return rows.map((r, i) => ({
    ...r,
    openingQuantity: String(base + (i < rem ? 1 : 0))
  }));
}

const emptyCore = (orgId = ''): ProductCore => ({
  organizationId: orgId,
  businessUnitId: '',
  sku: '',
  name: '',
  description: '',
  longDescription: '',
  categoryId: '',
  subCategoryId: '',
  brandId: '',
  manufacturer: '',
  uomId: '',
  packSizeId: '',
  currency: 'GBP',
  taxCodeId: '',
  supplierSku: '',
  leadTimeDays: '',
  remarks: '',
  hsCode: '',
  countryOfOriginId: '',
  status: 'active',
  isImpulse: false,
  sellingPrice: '',
  compareAtPrice: '',
  costPrice: '',
  barcode: '',
  trackInventory: true,
  openingQuantity: '',
  warehouseId: '',
  weightValue: '',
  weightUnit: 'g',
  lengthValue: '',
  widthValue: '',
  heightValue: '',
  dimensionUnit: 'cm'
});

function emptyBuckets(): ClassificationBuckets {
  return { category: [], sub_category: [], brand: [], uom: [], pack_size: [] };
}

function groupClassifications(rows: CatalogClassification[]): ClassificationBuckets {
  const out = emptyBuckets();
  for (const row of rows) {
    if (row.status && row.status !== 'active') continue;
    const bucket = out[row.type];
    if (!bucket) continue;
    if (!bucket.some((o) => o.id === String(row.id))) {
      bucket.push({ id: String(row.id), name: row.name });
    }
  }
  for (const key of Object.keys(out) as (keyof ClassificationBuckets)[]) {
    out[key].sort((a, b) => a.name.localeCompare(b.name));
  }
  return out;
}

type PendingLibraryMedia = LibraryMediaItem & { key: string };

function PendingImageThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="relative group h-24 w-24 overflow-hidden rounded-lg border border-dashed">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={file.name} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-muted/40 p-1 text-center text-[10px]">
          {file.name}
        </div>
      )}
      <button
        type="button"
        className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** Shopify-style option value chips: Enter / comma commits a tag; Backspace removes. */
function OptionValuesChips({
  values,
  onChange
}: {
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function commitDraft() {
    const parts = draft
      .split(/[,|]/)
      .map((v) => v.trim())
      .filter(Boolean);
    if (!parts.length) {
      setDraft('');
      return;
    }
    const next = [...values];
    for (const p of parts) {
      if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    }
    onChange(next);
    setDraft('');
  }

  function removeValue(value: string) {
    onChange(values.filter((v) => v !== value));
  }

  return (
    <div
      className="mt-1 flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-zaam-500/35"
      onClick={() => inputRef.current?.focus()}
    >
      {values.map((v) => (
        <span
          key={v}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium"
        >
          {v}
          <button
            type="button"
            className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              removeValue(v);
            }}
            aria-label={`Remove ${v}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        className="min-w-[7rem] flex-1 border-0 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-muted-foreground"
        placeholder={values.length ? 'Add value' : 'Add value — press Enter'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commitDraft();
          } else if (e.key === 'Backspace' && !draft && values.length) {
            e.preventDefault();
            removeValue(values[values.length - 1]);
          }
        }}
        onBlur={() => {
          if (draft.trim()) commitDraft();
        }}
      />
    </div>
  );
}

function cartesian(options: OptionAxis[]): string[][] {
  const active = options.filter((o) => o.name.trim() && o.values.length);
  if (!active.length) return [[]];
  return active.reduce<string[][]>(
    (acc, opt) => acc.flatMap((combo) => opt.values.map((v) => [...combo, v])),
    [[]]
  );
}

function skuPart(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
}

/** Build a sellable SKU from the product SKU + option values (e.g. TSHIRT-RED-L). */
function variantSkuFromOptions(
  baseSku: string,
  v: Pick<DraftVariant, 'option1Value' | 'option2Value' | 'option3Value'>
) {
  const base = baseSku.trim() || 'SKU';
  const suffix = [v.option1Value, v.option2Value, v.option3Value]
    .map((value) => skuPart(String(value || '')))
    .filter(Boolean)
    .join('-');
  return suffix ? `${base}-${suffix}` : base;
}

/** Fill any blank variant SKUs with a generated, unique SKU instead of blocking save. */
function ensureVariantSkus(rows: DraftVariant[], productSku: string): DraftVariant[] {
  const used = new Set(
    rows.map((row) => row.variantSku.trim().toUpperCase()).filter(Boolean)
  );
  let changed = false;
  const next = rows.map((row) => {
    if (row.variantSku.trim()) return row;
    const base = variantSkuFromOptions(productSku, row);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toUpperCase())) candidate = `${base}-${suffix++}`;
    used.add(candidate.toUpperCase());
    changed = true;
    return { ...row, variantSku: candidate };
  });
  return changed ? next : rows;
}

function num(v: string) {
  const t = v.trim();
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function int(v: string) {
  const t = v.trim();
  if (!t) return undefined;
  const n = parseInt(t, 10);
  return Number.isFinite(n) ? n : undefined;
}

function saveErrorMessage(e: unknown, fallback: string) {
  const err = e as { response?: { data?: { error?: { message?: string } } }; message?: string };
  return err?.response?.data?.error?.message || err?.message || fallback;
}

function Card({
  title,
  children,
  action
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      <div className="p-4 space-y-3">{children}</div>
    </section>
  );
}

function SideCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <div className="border-b border-border px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      </div>
      <div className="p-4 space-y-3">{children}</div>
    </section>
  );
}

function ClassificationSelect({
  label,
  value,
  options,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  options: ClassificationOption[];
  onChange: (next: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="text-sm block">
      {label}
      <div className="mt-1">
        <SearchableSelect
          value={value}
          onChange={onChange}
          options={options.map((o) => ({ value: o.id, label: o.name, searchText: o.name }))}
          placeholder={placeholder || 'Search…'}
          emptyLabel={placeholder || '—'}
        />
      </div>
    </label>
  );
}

function draftFromAxes(
  baseSku: string,
  productName: string,
  axes: OptionAxis[],
  defaults: Pick<ProductCore, 'sellingPrice' | 'costPrice' | 'currency'>
): DraftVariant[] {
  const active = axes
    .filter((a) => a.name.trim() && a.values.length)
    .slice(0, MAX_OPTIONS);
  if (!active.length) {
    return [
      {
        key: 'default',
        variantSku: baseSku || 'SKU',
        name: productName || 'Default',
        option1Name: '',
        option1Value: '',
        option2Name: '',
        option2Value: '',
        option3Name: '',
        option3Value: '',
        sellingPrice: defaults.sellingPrice,
        costPrice: defaults.costPrice,
        barcode: '',
        autoGenerateBarcode: true,
        openingQuantity: '',
        status: 'active'
      }
    ];
  }
  const combos = cartesian(active);
  return combos.map((values, i) => {
    const opts: Record<string, string> = {};
    for (let j = 0; j < MAX_OPTIONS; j++) {
      opts[`option${j + 1}Name`] = active[j]?.name.trim() ?? '';
      opts[`option${j + 1}Value`] = values[j] ?? '';
    }
    const suffix = values.map(skuPart).filter(Boolean).join('-');
    const sku = [baseSku || 'SKU', suffix].filter(Boolean).join('-');
    return {
      key: `gen-${i}-${suffix}`,
      variantSku: sku,
      name: [productName, ...values].filter(Boolean).join(' / '),
      option1Name: opts.option1Name,
      option1Value: opts.option1Value,
      option2Name: opts.option2Name,
      option2Value: opts.option2Value,
      option3Name: opts.option3Name,
      option3Value: opts.option3Value,
      sellingPrice: defaults.sellingPrice,
      costPrice: defaults.costPrice,
      barcode: '',
      autoGenerateBarcode: true,
      openingQuantity: '',
      status: 'active' as const
    };
  });
}

function axesFromVariants(variants: DraftVariant[]): OptionAxis[] {
  const axes: OptionAxis[] = [];
  for (let i = 1; i <= MAX_OPTIONS; i++) {
    const nameKey = `option${i}Name` as keyof DraftVariant;
    const valueKey = `option${i}Value` as keyof DraftVariant;
    const name = String(variants.find((v) => v[nameKey])?.[nameKey] || '').trim();
    if (!name) continue;
    const values = Array.from(
      new Set(
        variants
          .map((v) => String(v[valueKey] || '').trim())
          .filter(Boolean)
      )
    );
    if (values.length) axes.push({ name, values });
  }
  return axes;
}

export function ProductEditor({ catalogItemId }: { catalogItemId?: string }) {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const isEdit = Boolean(catalogItemId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [core, setCore] = useState<ProductCore>(() => emptyCore());
  const [autoGenerateSku, setAutoGenerateSku] = useState(!isEdit);
  const [axes, setAxes] = useState<OptionAxis[]>([]);
  const [variants, setVariants] = useState<DraftVariant[]>([]);
  const [removedVariantIds, setRemovedVariantIds] = useState<string[]>([]);
  const [variantGroups, setVariantGroups] = useState<DraftVariantGroup[]>([]);
  const [pendingChannelOverrides, setPendingChannelOverrides] = useState<PendingChannelOverrideMap>({});
  const [removedGroupIds, setRemovedGroupIds] = useState<string[]>([]);

  const [organizations, setOrganizations] = useState<any[]>([]);
  const [businessUnits, setBusinessUnits] = useState<any[]>([]);
  const [taxCodes, setTaxCodes] = useState<any[]>([]);
  const [classifications, setClassifications] = useState<ClassificationBuckets>(emptyBuckets());
  const [countries, setCountries] = useState<CatalogCountry[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [pendingLibraryMedia, setPendingLibraryMedia] = useState<PendingLibraryMedia[]>([]);
  const [pendingMediaDeletes, setPendingMediaDeletes] = useState<string[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [groupBy, setGroupBy] = useState(0);
  const [complianceDocs, setComplianceDocs] = useState<any[]>([]);
  const [complianceUploading, setComplianceUploading] = useState(false);
  const complianceInputRef = useRef<HTMLInputElement>(null);

  const markDirty = useCallback(() => setDirty(true), []);

  const patchCore = (patch: Partial<ProductCore>) => {
    setCore((c) => {
      const next = { ...c, ...patch };
      if (autoGenerateSku && patch.name !== undefined && patch.sku === undefined) {
        next.sku = generateAutoProductSku(patch.name);
      }
      return next;
    });
    markDirty();
  };

  const profit = useMemo(() => {
    const sell = num(core.sellingPrice);
    const cost = num(core.costPrice);
    if (sell == null || cost == null) return null;
    const p = sell - cost;
    const margin = sell > 0 ? (p / sell) * 100 : 0;
    return { profit: p, margin };
  }, [core.sellingPrice, core.costPrice]);

  const currencySymbol = core.currency === 'INR' ? '₹' : core.currency === 'EUR' ? '€' : core.currency === 'USD' ? '$' : '£';

  const hasOptionAxes = axes.some((a) => a.name.trim() && a.values.length > 0);

  async function reloadMasters(orgId: string) {
    const [orgs, bus, taxes, cls, ctries, wh] = await Promise.all([
      listOrganizations().catch(() => ({ data: [] as any[] })),
      listBusinessUnits(orgId, { activeOnly: true }).catch(() => ({ data: [] as any[] })),
      listTaxCodes({ organizationId: orgId }).catch(() => ({ data: [] as any[] })),
      listClassifications({ organizationId: orgId, status: 'active' }).catch(() => ({
        data: [] as CatalogClassification[]
      })),
      listCountries().catch(() => ({ data: [] as CatalogCountry[] })),
      listWarehouses({ organizationId: orgId, limit: 200, status: 'active' }).catch(() => ({
        data: [] as any[]
      }))
    ]);
    setOrganizations(orgs.data || []);
    setBusinessUnits(bus.data || []);
    setTaxCodes(taxes.data || []);
    setClassifications(groupClassifications(cls.data || []));
    setCountries(ctries.data || []);
    setWarehouses(wh.data || []);
  }

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const orgId = session?.user?.organizationId || '';
        if (!isEdit) {
          setCore(emptyCore(orgId));
          setAxes([]);
          setVariants(
            draftFromAxes('', '', [], { sellingPrice: '', costPrice: '', currency: 'GBP' })
          );
          await reloadMasters(orgId);
        } else if (catalogItemId) {
          const [{ data: item }, { data: variantRows }, groupRes, mediaRes, complianceRes] = await Promise.all([
            getCatalogItem(catalogItemId),
            listVariants({ catalogItemId, limit: 100 }),
            listVariantGroups({ catalogItemId }).catch(() => ({ data: [] })),
            listProductMedia({ catalogItemId }).catch(() => ({ data: [] })),
            listComplianceDocuments({ catalogItemId }).catch(() => ({ data: [] }))
          ]);
          if (cancelled) return;
          setComplianceDocs(
            (complianceRes as any).data ||
              item.complianceDocuments ||
              []
          );
          const orgId = item.organization?.id || session?.user?.organizationId || '';
          const first = (variantRows || [])[0];
          const attrs = first?.attributes && typeof first.attributes === 'object' ? first.attributes : {};
          setCore({
            ...emptyCore(orgId),
            organizationId: orgId,
            businessUnitId: item.businessUnit?.id || '',
            sku: item.sku || '',
            name: item.name || '',
            description: item.description || '',
            longDescription: item.longDescription || '',
            categoryId: item.categoryId ? String(item.categoryId) : '',
            subCategoryId: item.subCategoryId ? String(item.subCategoryId) : '',
            brandId: item.brandId ? String(item.brandId) : '',
            manufacturer: item.manufacturer || '',
            uomId: item.uomId ? String(item.uomId) : '',
            packSizeId: item.packSizeId ? String(item.packSizeId) : '',
            currency: item.currency || first?.costCurrency || 'GBP',
            taxCodeId: item.taxCode?.id || '',
            supplierSku: item.supplierSku || '',
            leadTimeDays: item.leadTimeDays != null ? String(item.leadTimeDays) : '',
            remarks: item.remarks || '',
            hsCode: item.hsCode || '',
            countryOfOriginId: item.countryOfOriginId ? String(item.countryOfOriginId) : '',
            status: item.status || 'active',
            isImpulse: Boolean(item.isImpulse),
            sellingPrice:
              first?.sellingPrice != null
                ? String(first.sellingPrice)
                : item.sellingPrice != null
                  ? String(item.sellingPrice)
                  : '',
            compareAtPrice: attrs.compareAtPrice != null ? String(attrs.compareAtPrice) : '',
            costPrice:
              first?.costPrice != null
                ? String(first.costPrice)
                : item.costPrice != null
                  ? String(item.costPrice)
                  : '',
            barcode: first?.barcodes?.[0]?.barcode || item.barcode || '',
            trackInventory: true,
            openingQuantity: (() => {
              const sum = (variantRows || []).reduce((acc: number, v: any) => acc + (Number(v.stockQty) || 0), 0);
              return sum > 0 ? String(sum) : '';
            })(),
            warehouseId: first?.stockByWarehouse?.[0]?.warehouseId || '',
            weightValue: first?.weightValue != null ? String(first.weightValue) : '',
            weightUnit: (first?.weightUnit as ProductCore['weightUnit']) || 'g',
            lengthValue: first?.lengthValue != null ? String(first.lengthValue) : '',
            widthValue: first?.widthValue != null ? String(first.widthValue) : '',
            heightValue: first?.heightValue != null ? String(first.heightValue) : '',
            dimensionUnit: (first?.dimensionUnit as ProductCore['dimensionUnit']) || 'cm'
          });
          const drafts: DraftVariant[] = (variantRows || []).map((v: any) => ({
            key: String(v.id),
            id: String(v.id),
            variantSku: v.variantSku || '',
            name: v.name || '',
            option1Name: v.option1Name || '',
            option1Value: v.option1Value || '',
            option2Name: v.option2Name || '',
            option2Value: v.option2Value || '',
            option3Name: v.option3Name || '',
            option3Value: v.option3Value || '',
            sellingPrice: fmtPrice2(v.sellingPrice),
            costPrice: fmtPrice2(v.costPrice),
            barcode: (v.barcodes || []).map((b: any) => b.barcode).filter(Boolean)[0] || '',
            autoGenerateBarcode: false,
            openingQuantity: v.stockQty != null ? String(v.stockQty) : '',
            status: v.status || 'active'
          }));
          setVariants(
            drafts.length
              ? drafts
              : draftFromAxes(item.sku, item.name, [], {
                  sellingPrice: '',
                  costPrice: '',
                  currency: item.currency || 'GBP'
                })
          );
          setAxes(axesFromVariants(drafts));
          setVariantGroups(
            ((groupRes as any).data || []).map((g: any) => ({
              key: String(g.id),
              id: String(g.id),
              variantKey: String(g.variant?.id || ''),
              variantId: g.variant?.id ? String(g.variant.id) : undefined,
              name: g.name || '',
              groupSku: g.groupSku || '',
              quantity: g.quantity != null ? String(g.quantity) : '1',
              unitPrice: g.unitPrice != null ? String(Number(g.unitPrice)) : '',
              totalPrice: g.totalPrice != null ? String(Number(g.totalPrice)) : '',
              status: g.status || 'active'
            }))
          );
          setMedia((mediaRes as any).data || []);
          await reloadMasters(orgId);
        }
        setDirty(false);
      } catch (e) {
        toast.error(saveErrorMessage(e, 'Failed to load product'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, catalogItemId, isEdit, session?.user?.organizationId]);

  function regenerateVariantsFromAxes(nextAxes: OptionAxis[], _keepExistingIds = false) {
    const generated = draftFromAxes(core.sku, core.name, nextAxes, {
      sellingPrice: '0',
      costPrice: '',
      currency: core.currency
    });

    const prevList = variants;
    const matchedPrevKeys = new Set<string>();
    const wasSingleDefault =
      prevList.length === 1 &&
      !prevList[0].option1Value &&
      !prevList[0].option2Value &&
      !prevList[0].option3Value;

    const byOpt = new Map<string, DraftVariant>();
    const bySku = new Map<string, DraftVariant>();
    for (const v of prevList) {
      byOpt.set([v.option1Value, v.option2Value, v.option3Value].join('|'), v);
      if (v.variantSku.trim()) bySku.set(v.variantSku.trim(), v);
    }

    const merged: DraftVariant[] = generated.map((g, idx) => {
      const optKey = [g.option1Value, g.option2Value, g.option3Value].join('|');
      let existing = byOpt.get(optKey) || bySku.get(g.variantSku.trim());
      if (!existing && wasSingleDefault && idx === 0 && generated.length >= 1) {
        existing = prevList[0];
      }
      if (existing) {
        matchedPrevKeys.add(existing.key);
        return {
          ...existing,
          option1Name: g.option1Name,
          option1Value: g.option1Value,
          option2Name: g.option2Name,
          option2Value: g.option2Value,
          option3Name: g.option3Name,
          option3Value: g.option3Value,
          name: g.name || existing.name
        };
      }
      return { ...g, sellingPrice: '0', costPrice: '', openingQuantity: '' };
    });

    const droppedIds = prevList
      .filter((v) => v.id && !matchedPrevKeys.has(v.key))
      .map((v) => v.id!);
    if (droppedIds.length) {
      setRemovedVariantIds((ids) => [...new Set([...ids, ...droppedIds])]);
    }

    const nextRows =
      core.trackInventory && core.openingQuantity.trim() !== ''
        ? distributeQuantity(merged, core.openingQuantity)
        : merged;

    setVariants(nextRows);
    setVariantGroups((prevGroups) =>
      prevGroups.map((grp) => {
        const match =
          nextRows.find((r) => r.key === grp.variantKey || (grp.variantId && r.id === grp.variantId)) ||
          nextRows[0];
        return match ? { ...grp, variantKey: match.key, variantId: match.id } : grp;
      })
    );
  }

  function applyAxes(next: OptionAxis[], regen = true) {
    setAxes(next);
    if (regen) regenerateVariantsFromAxes(next, isEdit);
    markDirty();
  }

  function updateAxis(index: number, patch: Partial<OptionAxis>, regen = false) {
    const next = axes.map((a, i) => (i === index ? { ...a, ...patch } : a));
    applyAxes(next, regen);
  }

  function commitAxesAndRegen() {
    regenerateVariantsFromAxes(axes, isEdit);
    markDirty();
  }

  async function quickCreateClassification(type: CatalogClassificationType, name: string) {
    try {
      const { data } = await createClassification({
        organizationId: core.organizationId,
        type,
        name
      });
      await reloadMasters(core.organizationId);
      toast.success(`Added ${name}`);
      return String(data.id);
    } catch (e) {
      toast.error(saveErrorMessage(e, 'Could not create classification'));
      return null;
    }
  }

  async function quickCreateCountry(code: string, name: string) {
    try {
      const { data } = await createCountry({ code, name });
      const list = await listCountries();
      setCountries(list.data || []);
      toast.success(`Added ${name}`);
      return String(data.id);
    } catch (e) {
      toast.error(saveErrorMessage(e, 'Could not create country'));
      return null;
    }
  }

  function onMediaPickerConfirm(result: { files: File[]; library: LibraryMediaItem[] }) {
    if (result.files.length) {
      setPendingImages((p) => [...p, ...result.files]);
    }
    if (result.library.length) {
      setPendingLibraryMedia((prev) => {
        const next = [...prev];
        for (const item of result.library) {
          if (next.some((m) => m.id === item.id || m.url === item.url)) continue;
          if (media.some((m: any) => String(m.id) === item.id || m.url === item.url)) continue;
          next.push({ ...item, key: `lib-${item.id}-${Date.now()}` });
        }
        return next;
      });
    }
    markDirty();
  }

  async function uploadPendingMedia(itemId: string) {
    if (!pendingImages.length && !pendingLibraryMedia.length) return;
    setUploadingMedia(true);
    try {
      let primaryAssigned = media.length > 0;
      for (let i = 0; i < pendingImages.length; i++) {
        const file = pendingImages[i];
        await createProductMedia(
          {
            catalogItemId: itemId,
            type: 'image',
            isPrimary: !primaryAssigned && i === 0
          },
          file
        );
        if (!primaryAssigned && i === 0) primaryAssigned = true;
      }
      for (let i = 0; i < pendingLibraryMedia.length; i++) {
        const lib = pendingLibraryMedia[i];
        await createProductMedia({
          catalogItemId: itemId,
          type: 'image',
          sourceMediaId: lib.id,
          altText: lib.altText || undefined,
          isPrimary: !primaryAssigned && i === 0 && !pendingImages.length
        });
        if (!primaryAssigned && i === 0 && !pendingImages.length) primaryAssigned = true;
      }
      setPendingImages([]);
      setPendingLibraryMedia([]);
      const res = await listProductMedia({ catalogItemId: itemId });
      setMedia(res.data || []);
    } finally {
      setUploadingMedia(false);
    }
  }

  function buildVariantPayload(v: DraftVariant, position: number): CreateCatalogVariantRow {
    return {
      variantSku: v.variantSku.trim(),
      name: v.name.trim() || undefined,
      option1Name: v.option1Name || undefined,
      option1Value: v.option1Value || undefined,
      option2Name: v.option2Name || undefined,
      option2Value: v.option2Value || undefined,
      option3Name: v.option3Name || undefined,
      option3Value: v.option3Value || undefined,
      sellingPrice: num(v.sellingPrice) ?? num(core.sellingPrice),
      costPrice: num(v.costPrice) ?? num(core.costPrice),
      costCurrency: core.currency,
      barcode: v.barcode.trim() || undefined,
      autoGenerateBarcode: v.autoGenerateBarcode && !v.barcode.trim(),
      warehouseId: core.warehouseId || undefined,
      openingQuantity: core.trackInventory
        ? (num(v.openingQuantity) ?? (!hasOptionAxes ? num(core.openingQuantity) : 0))
        : undefined,
      weightValue: num(core.weightValue),
      weightUnit: core.weightUnit,
      lengthValue: num(core.lengthValue),
      widthValue: num(core.widthValue),
      heightValue: num(core.heightValue),
      dimensionUnit: core.dimensionUnit,
      position,
      status: v.status
    };
  }

  async function onSave() {
    const resolvedSku =
      core.sku.trim() || (autoGenerateSku ? generateAutoProductSku(core.name) : '');
    if (resolvedSku !== core.sku) {
      setCore((c) => ({ ...c, sku: resolvedSku }));
    }
    if (!resolvedSku || !core.name.trim()) {
      toast.error('Title and product SKU are required');
      return;
    }
    if (!core.organizationId) {
      toast.error('Organisation is required');
      return;
    }
    if (!variants.length) {
      toast.error('Add at least one variant (or leave options empty for a simple product)');
      return;
    }
    // Blank variant SKUs are generated from the product SKU + option values.
    const saveVariants = ensureVariantSkus(variants, resolvedSku);
    if (saveVariants !== variants) {
      setVariants(saveVariants);
    }
    const skus = saveVariants.map((v) => v.variantSku.trim());
    if (new Set(skus).size !== skus.length) {
      toast.error('Variant SKUs must be unique');
      return;
    }
    if (saveVariants.some((v) => v.sellingPrice.trim() === '' || Number.isNaN(Number(v.sellingPrice)) || Number(v.sellingPrice) <= 0)) {
      toast.error('Selling price is required and must be greater than 0 for all variants');
      return;
    }
    if (core.trackInventory) {
      if (saveVariants.some((v) => v.openingQuantity.trim() === '' || Number.isNaN(Number(v.openingQuantity)) || Number(v.openingQuantity) < 0)) {
        toast.error('Available quantity is required for all variants (enter 0 or more)');
        return;
      }
      if (!core.warehouseId) {
        toast.error('Select a warehouse before saving inventory-tracked variants');
        return;
      }
    }

    setSaving(true);
    try {
      const itemPayload = {
        organizationId: core.organizationId,
        businessUnitId: core.businessUnitId || undefined,
        sku: resolvedSku,
        name: core.name.trim(),
        description: core.description || undefined,
        longDescription: core.longDescription || undefined,
        categoryId: core.categoryId || null,
        subCategoryId: core.subCategoryId || null,
        brandId: core.brandId || null,
        manufacturer: core.manufacturer || undefined,
        uomId: core.uomId || null,
        packSizeId: core.packSizeId || null,
        currency: core.currency,
        taxCodeId: core.taxCodeId || undefined,
        supplierSku: core.supplierSku || undefined,
        leadTimeDays: int(core.leadTimeDays),
        remarks: core.remarks || undefined,
        hsCode: core.hsCode || undefined,
        countryOfOriginId: core.countryOfOriginId || null,
        status: core.status,
        isImpulse: core.isImpulse,
        costPrice: num(core.costPrice),
        sellingPrice: num(core.sellingPrice),
        weightValue: num(core.weightValue),
        weightUnit: core.weightUnit,
        lengthValue: num(core.lengthValue),
        widthValue: num(core.widthValue),
        heightValue: num(core.heightValue),
        dimensionUnit: core.dimensionUnit,
        barcode: !hasOptionAxes ? core.barcode || undefined : undefined,
        warehouseId: core.warehouseId || undefined,
        openingQuantity:
          core.trackInventory && !hasOptionAxes ? num(core.openingQuantity) : undefined
      };

      if (!isEdit) {
        const { data: created } = await createCatalogItemWithVariants({
          ...itemPayload,
          variants: saveVariants.map((v, i) => buildVariantPayload(v, i))
        });
        const newId = created.id;
        const createdVariants: any[] = created.variants || [];
        const variantIdByKey = new Map<string, string>();
        saveVariants.forEach((v, idx) => {
          const matched =
            createdVariants.find((cv: any) => cv.variantSku === v.variantSku) || createdVariants[idx];
          if (matched?.id) variantIdByKey.set(v.key, String(matched.id));
        });

        // Ensure groupSku is unique and non-empty for every group
        const seenGroupSkus = new Set<string>();
        saveVariants.forEach((v) => {
          if (v.variantSku.trim()) seenGroupSkus.add(v.variantSku.trim().toUpperCase());
        });
        const resolvedGroups = variantGroups.map((g) => {
          const matchedVar = saveVariants.find((v) => v.key === g.variantKey || (g.variantId && v.id === g.variantId)) || saveVariants[0];
          const vSku = matchedVar?.variantSku?.trim() || 'SKU';
          const qty = Math.max(1, Math.round(Number(g.quantity) || 1));
          let base = g.groupSku.trim();
          if (!base) {
            base = `${vSku}-G${qty}`;
          }
          let uniqueSku = base;
          let suffix = 2;
          while (seenGroupSkus.has(uniqueSku.toUpperCase())) {
            uniqueSku = `${base}-${suffix++}`;
          }
          seenGroupSkus.add(uniqueSku.toUpperCase());
          return { ...g, groupSku: uniqueSku };
        });

        for (const g of resolvedGroups) {
          const targetVariantId = g.variantId || variantIdByKey.get(g.variantKey);
          const qty = Math.max(1, Math.round(Number(g.quantity) || 1));
          if (!targetVariantId || !g.name.trim()) continue;
          await createVariantGroup({
            catalogItemId: newId,
            variantId: targetVariantId,
            name: g.name.trim(),
            groupSku: g.groupSku.trim() || null,
            quantity: qty,
            unitPrice: g.unitPrice !== '' ? Number(g.unitPrice) : undefined,
            totalPrice: g.totalPrice !== '' ? Number(g.totalPrice) : undefined,
            currency: core.currency || 'GBP',
            status: g.status
          });
        }
        if (pendingImages.length || pendingLibraryMedia.length) await uploadPendingMedia(newId);
        const overrideEntries: Array<{ targetType: 'variant' | 'group'; targetId: string; channelKey: string; overridePrice: number | null }> = [];
        saveVariants.forEach((sv, idx) => {
          const targetVariantId = variantIdByKey.get(sv.key);
          if (!targetVariantId) return;
          const prefix = `idx:${idx}:`;
          Object.entries(pendingChannelOverrides).forEach(([k, val]) => {
            if (!k.startsWith(prefix)) return;
            const channelKey = k.slice(prefix.length);
            overrideEntries.push({
              targetType: 'variant',
              targetId: String(targetVariantId),
              channelKey,
              overridePrice: val.trim() === '' ? null : Number(val)
            });
          });
        });
        if (overrideEntries.length) {
          await saveItemChannelPricing(newId, overrideEntries, core.organizationId).catch(() => {});
        }
        toast.success('Product created');
        setDirty(false);
        router.push(`/catalog/items/${newId}`);
        return;
      }

      // Edit: update product, then sync variants
      await updateCatalogItem(catalogItemId!, {
        businessUnitId: itemPayload.businessUnitId,
        sku: itemPayload.sku,
        name: itemPayload.name,
        description: itemPayload.description,
        longDescription: itemPayload.longDescription,
        categoryId: itemPayload.categoryId,
        subCategoryId: itemPayload.subCategoryId,
        brandId: itemPayload.brandId,
        manufacturer: itemPayload.manufacturer,
        uomId: itemPayload.uomId,
        packSizeId: itemPayload.packSizeId,
        currency: itemPayload.currency,
        taxCodeId: itemPayload.taxCodeId,
        supplierSku: itemPayload.supplierSku,
        leadTimeDays: itemPayload.leadTimeDays,
        remarks: itemPayload.remarks,
        hsCode: itemPayload.hsCode,
        countryOfOriginId: itemPayload.countryOfOriginId,
        status: itemPayload.status,
        isImpulse: itemPayload.isImpulse
      });

      for (const id of removedVariantIds) {
        await deleteVariant(id).catch(() => undefined);
      }
      setRemovedVariantIds([]);

      const variantIdByKey = new Map<string, string>();
      for (let i = 0; i < saveVariants.length; i++) {
        const v = saveVariants[i];
        const payload = buildVariantPayload(v, i);
        if (v.id) {
          variantIdByKey.set(v.key, v.id);
          await updateVariant(v.id, {
            variantSku: payload.variantSku,
            name: payload.name,
            option1Name: payload.option1Name,
            option1Value: payload.option1Value,
            option2Name: payload.option2Name,
            option2Value: payload.option2Value,
            option3Name: payload.option3Name,
            option3Value: payload.option3Value,
            sellingPrice: payload.sellingPrice,
            costPrice: payload.costPrice,
            costCurrency: payload.costCurrency,
            barcode: payload.barcode,
            autoGenerateBarcode: payload.autoGenerateBarcode,
            warehouseId: payload.warehouseId,
            openingQuantity: payload.openingQuantity,
            weightValue: payload.weightValue,
            weightUnit: payload.weightUnit,
            lengthValue: payload.lengthValue,
            widthValue: payload.widthValue,
            heightValue: payload.heightValue,
            dimensionUnit: payload.dimensionUnit,
            position: payload.position,
            status: payload.status
          });
        } else {
          const createdVar = await createVariant({
            catalogItemId: catalogItemId!,
            ...payload
          });
          if (createdVar?.data?.id) {
            variantIdByKey.set(v.key, String(createdVar.data.id));
          }
        }
      }

      for (const gid of removedGroupIds) {
        await deleteVariantGroup(gid).catch(() => undefined);
      }
      setRemovedGroupIds([]);

      // Ensure groupSku is unique and non-empty for every group
      const seenGroupSkusUpdate = new Set<string>();
      saveVariants.forEach((v) => {
        if (v.variantSku.trim()) seenGroupSkusUpdate.add(v.variantSku.trim().toUpperCase());
      });
      const resolvedUpdateGroups = variantGroups.map((g) => {
        const matchedVar = saveVariants.find((v) => v.key === g.variantKey || (g.variantId && v.id === g.variantId)) || saveVariants[0];
        const vSku = matchedVar?.variantSku?.trim() || 'SKU';
        const qty = Math.max(1, Math.round(Number(g.quantity) || 1));
        let base = g.groupSku.trim();
        if (!base) {
          base = `${vSku}-G${qty}`;
        }
        let uniqueSku = base;
        let suffix = 2;
        while (seenGroupSkusUpdate.has(uniqueSku.toUpperCase())) {
          uniqueSku = `${base}-${suffix++}`;
        }
        seenGroupSkusUpdate.add(uniqueSku.toUpperCase());
        return { ...g, groupSku: uniqueSku };
      });

      for (const g of resolvedUpdateGroups) {
        const targetVariantId = g.variantId || variantIdByKey.get(g.variantKey);
        const qty = Math.max(1, Math.round(Number(g.quantity) || 1));
        if (!targetVariantId || !g.name.trim()) continue;
        if (g.id) {
          await updateVariantGroup(g.id, {
            variantId: targetVariantId,
            name: g.name.trim(),
            groupSku: g.groupSku,
            quantity: qty,
            unitPrice: g.unitPrice !== '' ? Number(g.unitPrice) : undefined,
            totalPrice: g.totalPrice !== '' ? Number(g.totalPrice) : undefined,
            currency: core.currency || 'GBP',
            status: g.status
          });
        } else {
          await createVariantGroup({
            catalogItemId: catalogItemId!,
            variantId: targetVariantId,
            name: g.name.trim(),
            groupSku: g.groupSku,
            quantity: qty,
            unitPrice: g.unitPrice !== '' ? Number(g.unitPrice) : undefined,
            totalPrice: g.totalPrice !== '' ? Number(g.totalPrice) : undefined,
            currency: core.currency || 'GBP',
            status: g.status
          });
        }
      }

      // Attach/upload new media BEFORE deleting unlinked rows so re-attaching a removed sourceMediaId never fails.
      const reattachedIds = new Set(pendingLibraryMedia.map((m) => String(m.id)));
      if (pendingImages.length || pendingLibraryMedia.length) await uploadPendingMedia(catalogItemId!);
      for (const mid of pendingMediaDeletes) {
        if (reattachedIds.has(mid)) continue;
        await deleteProductMedia(mid).catch(() => undefined);
      }
      setPendingMediaDeletes([]);

      // Refresh variants & groups from server
      const [{ data: refreshed }, { data: refreshedGroups }] = await Promise.all([
        listVariants({ catalogItemId, limit: 100 }),
        listVariantGroups({ catalogItemId }).catch(() => ({ data: [] }))
      ]);
      setVariantGroups(
        (refreshedGroups || []).map((g: any) => ({
          key: String(g.id),
          id: String(g.id),
          variantKey: String(g.variant?.id || ''),
          variantId: g.variant?.id ? String(g.variant.id) : undefined,
          name: g.name || '',
          groupSku: g.groupSku || '',
          quantity: g.quantity != null ? String(g.quantity) : '1',
          unitPrice: g.unitPrice != null ? String(Number(g.unitPrice)) : '',
          totalPrice: g.totalPrice != null ? String(Number(g.totalPrice)) : '',
          status: g.status || 'active'
        }))
      );
      setVariants(
        (refreshed || []).map((v: any) => ({
          key: String(v.id),
          id: String(v.id),
          variantSku: v.variantSku || '',
          name: v.name || '',
          option1Name: v.option1Name || '',
          option1Value: v.option1Value || '',
          option2Name: v.option2Name || '',
          option2Value: v.option2Value || '',
          option3Name: v.option3Name || '',
          option3Value: v.option3Value || '',
          sellingPrice: fmtPrice2(v.sellingPrice),
          costPrice: fmtPrice2(v.costPrice),
          barcode: (v.barcodes || []).map((b: any) => b.barcode).filter(Boolean)[0] || '',
          autoGenerateBarcode: false,
          openingQuantity: v.stockQty != null ? String(v.stockQty) : '',
          status: v.status || 'active'
        }))
      );

      toast.success('Product saved');
      setDirty(false);
    } catch (e) {
      toast.error(saveErrorMessage(e, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  if (!hydrated || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading product…
      </div>
    );
  }

  return (
    <div className="pb-24">
      {/* Sticky save bar (Shopify-style) */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/catalog/items"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Products
            </Link>
            <span className="text-muted-foreground">/</span>
            <h1 className="truncate text-lg font-semibold">
              {isEdit ? core.name || 'Edit product' : 'Add product'}
            </h1>
            {isEdit && (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                  core.status === 'active'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {core.status}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {dirty && (
              <span className="text-xs text-amber-700 dark:text-amber-400">Unsaved changes</span>
            )}
            <button
              type="button"
              className="btn btn-outline"
              disabled={saving}
              onClick={() => router.push('/catalog/items')}
            >
              Discard
            </button>
            <button
              type="button"
              className="btn btn-primary inline-flex items-center gap-2"
              disabled={saving || uploadingMedia}
              onClick={onSave}
            >
              {(saving || uploadingMedia) && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? (saving ? 'Updating…' : 'Update product') : (saving ? 'Saving…' : 'Save product')}
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* LEFT column */}
        <div className="space-y-4 min-w-0">
          <Card title="Title">
            <label className="text-sm block">
              Title <span className="text-destructive">*</span>
              <input
                className="mt-1 input w-full text-base font-medium"
                value={core.name}
                onChange={(e) => patchCore({ name: e.target.value })}
                placeholder="e.g. Dosa Parosa? (Millet Dosa Mix)"
                required
              />
            </label>
            <label className="text-sm block">
              Description
              <textarea
                className="mt-1 input w-full min-h-[120px]"
                value={core.longDescription || core.description}
                onChange={(e) =>
                  patchCore({
                    longDescription: e.target.value,
                    description: e.target.value.slice(0, 500)
                  })
                }
                placeholder="Ingredients, benefits, serving suggestions…"
              />
            </label>
          </Card>

          <Card
            title="Media"
            action={
              <button
                type="button"
                className="btn btn-outline text-xs inline-flex items-center gap-1"
                onClick={() => setMediaPickerOpen(true)}
              >
                <Upload className="h-3.5 w-3.5" /> Add media
              </button>
            }
          >
            <div className="flex flex-wrap gap-3">
              {media.map((m) => (
                <div key={m.id} className="relative group">
                  <MediaThumb url={m.url || m.fileUrl} className="h-24 w-24 rounded-lg object-cover border" />
                  {m.isPrimary && (
                    <span className="absolute left-1 top-1 rounded bg-black/60 p-0.5 text-amber-300">
                      <Star className="h-3 w-3" />
                    </span>
                  )}
                  <button
                    type="button"
                    className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white opacity-0 group-hover:opacity-100"
                    onClick={() => {
                      setPendingMediaDeletes((p) => [...p, m.id]);
                      setMedia((prev) => prev.filter((x) => x.id !== m.id));
                      markDirty();
                    }}
                    aria-label="Remove image"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {pendingLibraryMedia.map((m) => (
                <div key={m.key} className="relative group">
                  <MediaThumb url={m.url} className="h-24 w-24 rounded-lg object-cover border border-dashed" />
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[9px] text-white">
                    Library
                  </span>
                  <button
                    type="button"
                    className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white"
                    onClick={() =>
                      setPendingLibraryMedia((p) => p.filter((x) => x.key !== m.key))
                    }
                    aria-label="Remove library image"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {pendingImages.map((f, i) => (
                <PendingImageThumb
                  key={`p-${i}-${f.name}-${f.size}`}
                  file={f}
                  onRemove={() => setPendingImages((p) => p.filter((_, idx) => idx !== i))}
                />
              ))}
              {!media.length && !pendingImages.length && !pendingLibraryMedia.length ? (
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="flex h-28 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground transition hover:border-zaam-500/50 hover:bg-muted/30 hover:text-foreground"
                >
                  <ImageIcon className="h-6 w-6" />
                  <span>Add images or select from library</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground transition hover:border-zaam-500/50 hover:bg-muted/30"
                  aria-label="Add more media"
                >
                  <Plus className="h-5 w-5" />
                  Add
                </button>
              )}
            </div>
          </Card>

          {isEdit && catalogItemId && (
            <Card
              title="Compliance documents"
              action={
                <div className="flex items-center gap-2">
                  <Link
                    href={`/catalog/compliance-documents`}
                    className="text-xs text-primary hover:underline"
                  >
                    Manage all
                  </Link>
                  <button
                    type="button"
                    className="btn btn-outline text-xs inline-flex items-center gap-1"
                    disabled={complianceUploading}
                    onClick={() => complianceInputRef.current?.click()}
                  >
                    {complianceUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload
                  </button>
                  <input
                    ref={complianceInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = '';
                      if (!files.length || !catalogItemId) return;
                      setComplianceUploading(true);
                      const created: any[] = [];
                      for (const file of files) {
                        try {
                          const res = await createComplianceDocument(
                            {
                              catalogItemId,
                              type: 'other',
                              name: file.name.replace(/\.[^.]+$/, '') || file.name,
                              status: 'active'
                            },
                            file
                          );
                          created.push(res.data);
                        } catch (err: any) {
                          toast.error(
                            err?.response?.data?.error?.message ||
                              `Failed to upload ${file.name}`
                          );
                        }
                      }
                      if (created.length) {
                        setComplianceDocs((prev) => [...created, ...prev]);
                        toast.success(
                          created.length === 1
                            ? 'Compliance document uploaded'
                            : `${created.length} compliance documents uploaded`
                        );
                      }
                      setComplianceUploading(false);
                    }}
                  />
                </div>
              }
            >
              {complianceDocs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No compliance documents linked to this product yet. Upload MSDS, certificates, or test reports here.
                </p>
              ) : (
                <ul className="space-y-2">
                  {complianceDocs.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{doc.name}</div>
                        <div className="text-xs text-muted-foreground capitalize">
                          {String(doc.type || 'other').replace(/_/g, ' ')}
                          {doc.status ? ` · ${doc.status}` : ''}
                        </div>
                      </div>
                      {(doc.documentUrl || doc.url) && (
                        <a
                          href={doc.documentUrl || doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-primary hover:underline shrink-0"
                        >
                          View
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card title="Category">
            <div className="grid gap-3 sm:grid-cols-2">
              <ClassificationSelect
                label="Category"
                value={core.categoryId}
                options={classifications.category}
                onChange={(categoryId) => patchCore({ categoryId })}
                placeholder="Select category…"
              />
              <ClassificationSelect
                label="Sub-category"
                value={core.subCategoryId}
                options={classifications.sub_category}
                onChange={(subCategoryId) => patchCore({ subCategoryId })}
                placeholder="Optional"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Category drives reporting; tax rate is set separately in the sidebar.
              {' '}
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={async () => {
                  const raw = window.prompt('New category name');
                  if (!raw?.trim()) return;
                  const id = await quickCreateClassification('category', raw.trim());
                  if (id) patchCore({ categoryId: id });
                }}
              >
                Add new category
              </button>
            </p>
          </Card>

          <Card
            title="Inventory"
            action={
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-zaam-500"
                  checked={core.trackInventory}
                  onChange={(e) => patchCore({ trackInventory: e.target.checked })}
                />
                Track quantity
              </label>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Product SKU (catalogue) <span className="text-destructive">*</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-normal text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-zaam-500"
                      checked={autoGenerateSku}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoGenerateSku(checked);
                        if (checked && !core.sku.trim()) {
                          patchCore({ sku: generateAutoProductSku(core.name) });
                        }
                      }}
                    />
                    Auto-generate SKU
                  </label>
                </div>
                <input
                  className="mt-1 input w-full"
                  value={core.sku}
                  placeholder={autoGenerateSku ? 'Auto-generated from title' : 'Enter product SKU'}
                  onChange={(e) => {
                    if (autoGenerateSku) setAutoGenerateSku(false);
                    patchCore({ sku: e.target.value });
                  }}
                  required
                />
              </div>
              {!hasOptionAxes && (
                <label className="text-sm">
                  Barcode (ISBN, UPC, GTIN…)
                  <input
                    className="mt-1 input w-full"
                    value={core.barcode}
                    onChange={(e) => patchCore({ barcode: e.target.value })}
                  />
                </label>
              )}
              {core.trackInventory && (
                <label className="text-sm">
                  Total Quantity (Sum of Variants)
                  <input
                    className="mt-1 input w-full bg-muted/40 cursor-not-allowed"
                    type="number"
                    min="0"
                    readOnly
                    placeholder="Auto-calculated sum of variant quantities"
                    value={
                      hasOptionAxes
                        ? variants.reduce(
                            (sum, v) => sum + Math.max(0, Math.floor(Number(v.openingQuantity) || 0)),
                            0
                          )
                        : (variants[0]?.openingQuantity ?? core.openingQuantity)
                    }
                  />
                </label>
              )}
              <label className="text-sm">
                Warehouse
                <div className="mt-1">
                  <SearchableSelect
                    value={core.warehouseId}
                    onChange={(warehouseId) => patchCore({ warehouseId })}
                    placeholder="Stock location…"
                    emptyLabel="None"
                    options={warehouses.map((w) => ({
                      value: String(w.id),
                      label: w.code && w.name ? `${w.code} — ${w.name}` : w.name || w.code || String(w.id),
                      searchText: `${w.code || ''} ${w.name || ''}`
                    }))}
                  />
                </div>
                <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                  Warehouse ID:{' '}
                  {core.warehouseId ? (
                    <span className="font-mono text-foreground">{core.warehouseId}</span>
                  ) : (
                    'select a warehouse to see its ID'
                  )}
                </span>
              </label>
            </div>
            {hasOptionAxes && (
              <p className="text-xs text-muted-foreground">
                Quantity and barcode are set per variant row below (Ethos stock is variant-based).
              </p>
            )}
          </Card>

          <Card title="Shipping">
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="text-sm">
                Weight
                <input
                  className="mt-1 input w-full"
                  type="number"
                  step="0.01"
                  value={core.weightValue}
                  onChange={(e) => patchCore({ weightValue: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Unit
                <select
                  className="mt-1 select w-full"
                  value={core.weightUnit}
                  onChange={(e) =>
                    patchCore({ weightUnit: e.target.value as ProductCore['weightUnit'] })
                  }
                >
                  <option value="g">g</option>
                  <option value="kg">kg</option>
                  <option value="lb">lb</option>
                  <option value="oz">oz</option>
                </select>
              </label>
              <label className="text-sm sm:col-span-2">
                Dimensions (L × W × H)
                <div className="mt-1 flex gap-1">
                  <input
                    className="input w-full"
                    placeholder="L"
                    value={core.lengthValue}
                    onChange={(e) => patchCore({ lengthValue: e.target.value })}
                  />
                  <input
                    className="input w-full"
                    placeholder="W"
                    value={core.widthValue}
                    onChange={(e) => patchCore({ widthValue: e.target.value })}
                  />
                  <input
                    className="input w-full"
                    placeholder="H"
                    value={core.heightValue}
                    onChange={(e) => patchCore({ heightValue: e.target.value })}
                  />
                  <select
                    className="select"
                    value={core.dimensionUnit}
                    onChange={(e) =>
                      patchCore({ dimensionUnit: e.target.value as ProductCore['dimensionUnit'] })
                    }
                  >
                    <option value="cm">cm</option>
                    <option value="m">m</option>
                    <option value="in">in</option>
                    <option value="ft">ft</option>
                  </select>
                </div>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              <label className="text-sm">
                Country of origin
                <div className="mt-1">
                  <SearchableSelect
                    value={core.countryOfOriginId}
                    onChange={(countryOfOriginId) => patchCore({ countryOfOriginId })}
                    placeholder="Search country…"
                    emptyLabel="None"
                    options={countries.map((c) => ({
                      value: String(c.id),
                      label: `${c.name} (${c.code})`,
                      searchText: `${c.name} ${c.code}`
                    }))}
                  />
                </div>
                <button
                  type="button"
                  className="mt-1 text-xs text-primary hover:underline"
                  onClick={async () => {
                    const code = window.prompt('Country code (e.g. IN)');
                    if (!code?.trim()) return;
                    const name = window.prompt('Country name');
                    if (!name?.trim()) return;
                    const id = await quickCreateCountry(code.trim().toUpperCase(), name.trim());
                    if (id) patchCore({ countryOfOriginId: id });
                  }}
                >
                  + Add country
                </button>
              </label>
              <label className="text-sm">
                HS code
                <input
                  className="mt-1 input w-full"
                  maxLength={20}
                  value={core.hsCode}
                  onChange={(e) => patchCore({ hsCode: e.target.value })}
                  placeholder="Customs / tariff code"
                />
              </label>
            </div>
          </Card>

          <Card title="Variants">
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Options create variants (e.g. Size → S / M / L). Type a value and press Enter.
              </p>
              {axes.map((axis, idx) => (
                <div key={idx} className="rounded-lg border border-border p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <label className="text-sm flex-1">
                      Option name
                      <input
                        className="mt-1 input w-full"
                        placeholder="e.g. Size, Color"
                        value={axis.name}
                        onChange={(e) => updateAxis(idx, { name: e.target.value }, false)}
                        onBlur={commitAxesAndRegen}
                      />
                    </label>
                    <button
                      type="button"
                      className="mt-6 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                      title="Remove option"
                      onClick={() => {
                        const next = axes.filter((_, i) => i !== idx);
                        applyAxes(next, true);
                      }}
                      aria-label="Remove option"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="text-sm">
                    <span className="mb-0.5 block">Option values</span>
                    <OptionValuesChips
                      values={axis.values}
                      onChange={(values) => updateAxis(idx, { values }, true)}
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Press Enter or comma to add · Backspace removes the last value
                    </p>
                  </div>
                </div>
              ))}

              {!axes.length && (
                <button
                  type="button"
                  className="btn btn-outline w-full text-sm inline-flex items-center justify-center gap-2"
                  onClick={() => applyAxes([{ name: '', values: [] }], false)}
                >
                  <Plus className="h-4 w-4" /> Add options like size or color
                </button>
              )}

              {axes.length > 0 && axes.length < MAX_OPTIONS && (
                <button
                  type="button"
                  className="text-sm text-primary hover:underline inline-flex items-center gap-1"
                  onClick={() => applyAxes([...axes, { name: '', values: [] }], false)}
                >
                  <Plus className="h-3.5 w-3.5" /> Add another option
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {hasOptionAxes && (
                  <label className="text-xs flex items-center gap-1.5">
                    Group by
                    <SearchableSelect value={(groupBy) == null ? '' : String(groupBy)} onChange={(v: string) => setGroupBy(Number(v))} options={axes
                        .filter((a) => a.name.trim()).map((a, i) => ({ value: String(i), label: `${a.name}` }))} />
                  </label>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Variant</th>
                      <th className="px-3 py-2 font-medium">
                        SKU <span className="text-destructive font-bold">*</span>
                      </th>
                      <th className="px-3 py-2 font-medium">
                        Price ({currencySymbol}) <span className="text-destructive font-bold">*</span>
                      </th>
                      <th className="px-3 py-2 font-medium">Cost Price ({currencySymbol})</th>
                      {core.trackInventory && (
                        <th className="px-3 py-2 font-medium">
                          Available Qty <span className="text-destructive font-bold">*</span>
                        </th>
                      )}
                      <th className="px-3 py-2 font-medium">Barcode</th>
                      <th className="px-3 py-2 font-medium w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, i) => {
                      const label =
                        [v.option1Value, v.option2Value, v.option3Value].filter(Boolean).join(' / ') ||
                        v.name ||
                        'Default';
                      return (
                        <tr key={v.key} className="border-t border-border">
                          <td className="px-3 py-2">
                            <div className="font-medium">{label}</div>
                            {v.id && (
                              <div className="text-[10px] text-muted-foreground">Saved</div>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              className="input w-full min-w-[110px] text-xs"
                              value={v.variantSku}
                              onChange={(e) => {
                                const variantSku = e.target.value;
                                setVariants((prev) =>
                                  prev.map((row, idx) => (idx === i ? { ...row, variantSku } : row))
                                );
                                markDirty();
                              }}
                              onBlur={() => {
                                if (variants[i]?.variantSku.trim()) return;
                                setVariants((prev) => ensureVariantSkus(prev, core.sku));
                                markDirty();
                              }}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              className="input w-24 text-xs"
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              value={v.sellingPrice}
                              onChange={(e) => {
                                const sellingPrice = e.target.value;
                                setVariants((prev) =>
                                  prev.map((row, idx) => (idx === i ? { ...row, sellingPrice } : row))
                                );
                                markDirty();
                              }}
                              onBlur={(e) => {
                                const formatted = fmtPrice2(e.target.value);
                                if (formatted !== e.target.value) {
                                  setVariants((prev) =>
                                    prev.map((row, idx) => (idx === i ? { ...row, sellingPrice: formatted } : row))
                                  );
                                }
                              }}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              className="input w-24 text-xs"
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              value={v.costPrice}
                              onChange={(e) => {
                                const costPrice = e.target.value;
                                setVariants((prev) =>
                                  prev.map((row, idx) => (idx === i ? { ...row, costPrice } : row))
                                );
                                markDirty();
                              }}
                              onBlur={(e) => {
                                const formatted = fmtPrice2(e.target.value);
                                if (formatted !== e.target.value) {
                                  setVariants((prev) =>
                                    prev.map((row, idx) => (idx === i ? { ...row, costPrice: formatted } : row))
                                  );
                                }
                              }}
                            />
                          </td>
                          {core.trackInventory && (
                            <td className="px-3 py-2">
                              <input
                                className="input w-20 text-xs"
                                type="number"
                                min="0"
                                value={v.openingQuantity}
                                onChange={(e) => {
                                  const openingQuantity = e.target.value;
                                  setVariants((prev) =>
                                    prev.map((row, idx) =>
                                      idx === i ? { ...row, openingQuantity } : row
                                    )
                                  );
                                  markDirty();
                                }}
                              />
                            </td>
                          )}
                          <td className="px-3 py-2">
                            <input
                              className="input w-full min-w-[100px] text-xs"
                              value={v.barcode}
                              placeholder={v.autoGenerateBarcode ? 'Auto' : ''}
                              onChange={(e) => {
                                const barcode = e.target.value;
                                setVariants((prev) =>
                                  prev.map((row, idx) =>
                                    idx === i
                                      ? { ...row, barcode, autoGenerateBarcode: !barcode.trim() }
                                      : row
                                  )
                                );
                                markDirty();
                              }}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              className="p-1 text-muted-foreground hover:text-destructive"
                              title="Remove variant"
                              onClick={() => {
                                if (v.id) setRemovedVariantIds((ids) => [...ids, v.id!]);
                                setVariants((prev) => prev.filter((_, idx) => idx !== i));
                                markDirty();
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {core.trackInventory && (() => {
                const allocated = variants.reduce(
                  (sum, v) => sum + Math.max(0, Math.floor(Number(v.openingQuantity) || 0)),
                  0
                );
                const maxTotal =
                  core.openingQuantity.trim() !== ''
                    ? Math.max(0, Math.floor(Number(core.openingQuantity) || 0))
                    : null;
                const over = maxTotal !== null && allocated > maxTotal;
                return (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-xs ${
                      over
                        ? 'bg-destructive/10 text-destructive border border-destructive/30'
                        : 'bg-muted/40 text-muted-foreground'
                    }`}
                  >
                    <span>
                      Allocated across {variants.length} variant{variants.length === 1 ? '' : 's'}:{' '}
                      <strong className={over ? 'text-destructive' : 'text-foreground'}>
                        {allocated}
                      </strong>
                      {maxTotal !== null ? ` / ${maxTotal} Total Quantity` : ''}
                    </span>
                    {over && (
                      <span className="font-medium">
                        Exceeds Total Quantity by {allocated - maxTotal!} — reduce variant quantities or increase Total Quantity.
                      </span>
                    )}
                  </div>
                );
              })()}
              <p className="text-xs text-muted-foreground">
                Inventory is tracked per variant at the selected warehouse (Ethos / Zaam stock model).
              </p>
            </div>
          </Card>

          <Card title="Groups (Bulk Packs)">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Create bulk selling groups from your variants (e.g., 200-unit pack or 5-unit pack). Selling a group deducts the group&apos;s unit quantity from the variant&apos;s stock.
                </p>
                <button
                  type="button"
                  className="btn btn-outline text-xs inline-flex items-center gap-1.5"
                  disabled={!variants.length}
                  onClick={() => {
                    const v = variants[0];
                    if (!v) return;
                    const vLabel =
                      [v.option1Value, v.option2Value, v.option3Value].filter(Boolean).join(' / ') ||
                      v.name ||
                      v.variantSku ||
                      'Default';
                    const defaultUnit = Number(v.sellingPrice || core.sellingPrice || 0);
                    const defaultQty = 10;
                    const existingGroupSkus = new Set(variantGroups.map((row) => row.groupSku.trim().toUpperCase()));
                    const vSku = v.variantSku || 'SKU';
                    const uniqueNum = Date.now().toString().slice(-4);
                    let autoGroupSku = `${vSku}-G${defaultQty}-${uniqueNum}`;
                    let suffix = 2;
                    while (existingGroupSkus.has(autoGroupSku.toUpperCase())) {
                      autoGroupSku = `${vSku}-G${defaultQty}-${uniqueNum}-${suffix++}`;
                    }
                    setVariantGroups((prev) => [
                      ...prev,
                      {
                        key: `new-group-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        variantKey: v.key,
                        variantId: v.id,
                        name: `${vLabel} × ${defaultQty}`,
                        groupSku: autoGroupSku,
                        quantity: String(defaultQty),
                        unitPrice: defaultUnit > 0 ? String(defaultUnit) : '',
                        totalPrice: defaultUnit > 0 ? (defaultUnit * defaultQty).toFixed(2) : '',
                        status: 'active'
                      }
                    ]);
                    markDirty();
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add group
                </button>
              </div>

              {variantGroups.length > 0 ? (
                <div className="space-y-3">
                  {variantGroups.map((g, idx) => {
                    const matchedVar =
                      variants.find((v) => v.key === g.variantKey || (g.variantId && v.id === g.variantId)) ||
                      variants[0];
                    const varStock = Number(matchedVar?.openingQuantity || 0);
                    const packQty = Math.max(1, Math.round(Number(g.quantity) || 1));
                    const availGroups = Math.floor(varStock / packQty);
                    return (
                      <div key={g.key} className="rounded-xl border border-border bg-muted/15 p-3 space-y-3">
                        <div className="grid gap-3 sm:grid-cols-12 items-end">
                          <label className="text-xs sm:col-span-4">
                            <span className="block font-medium text-muted-foreground mb-1">Variant</span>
                            <select
                              className="input text-xs w-full"
                              value={g.variantKey}
                              onChange={(e) => {
                                const nextKey = e.target.value;
                                const nextVar = variants.find((v) => v.key === nextKey);
                                setVariantGroups((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, variantKey: nextKey, variantId: nextVar?.id }
                                      : row
                                  )
                                );
                                markDirty();
                              }}
                            >
                              {variants.map((v) => {
                                const vLabel =
                                  [v.option1Value, v.option2Value, v.option3Value].filter(Boolean).join(' / ') ||
                                  v.name ||
                                  v.variantSku ||
                                  'Default';
                                return (
                                  <option key={v.key} value={v.key}>
                                    {vLabel} ({v.openingQuantity || 0} avail)
                                  </option>
                                );
                              })}
                            </select>
                          </label>

                          <label className="text-xs sm:col-span-4">
                            <span className="block font-medium text-muted-foreground mb-1">Group Name</span>
                            <input
                              className="input text-xs w-full"
                              placeholder="e.g. Pack of 200"
                              value={g.name}
                              onChange={(e) => {
                                const name = e.target.value;
                                setVariantGroups((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, name } : row))
                                );
                                markDirty();
                              }}
                            />
                          </label>

                          <label className="text-xs sm:col-span-2">
                            <span className="block font-medium text-muted-foreground mb-1">
                              Group SKU <span className="text-destructive">*</span>
                            </span>
                            <input
                              className="input text-xs w-full"
                              placeholder="e.g. SKU-G10"
                              value={g.groupSku}
                              onChange={(e) => {
                                const groupSku = e.target.value;
                                setVariantGroups((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, groupSku } : row))
                                );
                                markDirty();
                              }}
                              onBlur={(e) => {
                                if (!e.target.value.trim()) {
                                  const v = variants.find((x) => x.key === g.variantKey || x.id === g.variantId) || variants[0];
                                  const uniqueNum = Date.now().toString().slice(-4);
                                  const base = `${v?.variantSku || 'SKU'}-G${g.quantity || 10}-${uniqueNum}`;
                                  const used = new Set(variantGroups.filter((_, i) => i !== idx).map((r) => r.groupSku.trim().toUpperCase()));
                                  let finalSku = base;
                                  let s = 2;
                                  while (used.has(finalSku.toUpperCase())) {
                                    finalSku = `${base}-${s++}`;
                                  }
                                  setVariantGroups((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, groupSku: finalSku } : row))
                                  );
                                  markDirty();
                                }
                              }}
                            />
                          </label>

                          <div className="sm:col-span-2 flex items-end gap-2">
                            <label className="text-xs flex-1">
                              <span className="block font-medium text-muted-foreground mb-1">Status</span>
                              <select
                                className="input text-xs w-full"
                                value={g.status}
                                onChange={(e) => {
                                  const status = e.target.value as 'active' | 'inactive';
                                  setVariantGroups((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, status } : row))
                                  );
                                  markDirty();
                                }}
                              >
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                              </select>
                            </label>
                            <button
                              type="button"
                              className="mb-1 rounded-md p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              title="Remove group"
                              onClick={() => {
                                if (g.id) setRemovedGroupIds((ids) => [...ids, g.id!]);
                                setVariantGroups((prev) => prev.filter((_, i) => i !== idx));
                                markDirty();
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-4 items-end pt-2 border-t border-border/60">
                          <label className="text-xs">
                            <span className="block font-medium text-muted-foreground mb-1">Units / Group</span>
                            <input
                              className="input text-xs w-full"
                              type="number"
                              min="1"
                              step="1"
                              value={g.quantity}
                              onChange={(e) => {
                                const quantity = e.target.value;
                                const q = Math.max(1, Number(quantity) || 1);
                                const u = Number(g.unitPrice);
                                const t = Number(g.totalPrice);
                                let nextTotal = g.totalPrice;
                                let nextUnit = g.unitPrice;
                                if (g.unitPrice !== '' && !Number.isNaN(u)) {
                                  nextTotal = (u * q).toFixed(2);
                                } else if (g.totalPrice !== '' && !Number.isNaN(t)) {
                                  nextUnit = (t / q).toFixed(4);
                                }
                                setVariantGroups((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, quantity, unitPrice: nextUnit, totalPrice: nextTotal }
                                      : row
                                  )
                                );
                                markDirty();
                              }}
                            />
                          </label>

                          <label className="text-xs">
                            <span className="block font-medium text-muted-foreground mb-1">
                              Price / Unit ({currencySymbol})
                            </span>
                            <input
                              className="input text-xs w-full"
                              type="number"
                              min="0"
                              step="0.0001"
                              placeholder="0.00"
                              value={g.unitPrice}
                              onChange={(e) => {
                                const unitPrice = e.target.value;
                                const u = Number(unitPrice);
                                const q = Math.max(1, Number(g.quantity) || 1);
                                const totalPrice =
                                  unitPrice !== '' && !Number.isNaN(u) ? (u * q).toFixed(2) : '';
                                setVariantGroups((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, unitPrice, totalPrice } : row
                                  )
                                );
                                markDirty();
                              }}
                            />
                          </label>

                          <label className="text-xs">
                            <span className="block font-medium text-muted-foreground mb-1">
                              Total Group Price ({currencySymbol})
                            </span>
                            <input
                              className="input text-xs w-full bg-muted/40 cursor-not-allowed font-semibold text-foreground"
                              type="number"
                              min="0"
                              step="0.01"
                              readOnly
                              tabIndex={-1}
                              placeholder="0.00"
                              value={g.totalPrice}
                            />
                          </label>

                          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-xs">
                            <span className="text-muted-foreground">Avail. Groups</span>
                            <span className="font-semibold text-foreground">
                              {availGroups} {availGroups === 1 ? 'group' : 'groups'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No bulk groups configured yet. Click &ldquo;Add group&rdquo; to create pack sizes (e.g. 200 units, 50 units, 5 units) for any variant.
                </div>
              )}
            </div>
          </Card>

          <ChannelPricingCard
            itemId={catalogItemId}
            organizationId={core.organizationId}
            currencySymbol={currencySymbol}
            draftVariants={variants.map((v) => ({
              id: v.id,
              sku: v.variantSku,
              name: v.name,
              price: v.sellingPrice
            }))}
            pendingOverrides={pendingChannelOverrides}
            onPendingOverridesChange={(next) => {
              setPendingChannelOverrides(next);
              markDirty();
            }}
          />

          <Card title="Zaam extras">
            <div className="grid gap-3 sm:grid-cols-2">
              <ClassificationSelect
                label="Unit of measure (UOM)"
                value={core.uomId}
                options={classifications.uom}
                onChange={(uomId) => patchCore({ uomId })}
              />
              <ClassificationSelect
                label="Pack size"
                value={core.packSizeId}
                options={classifications.pack_size}
                onChange={(packSizeId) => patchCore({ packSizeId })}
              />
              <label className="text-sm">
                Supplier SKU
                <input
                  className="mt-1 input w-full"
                  value={core.supplierSku}
                  onChange={(e) => patchCore({ supplierSku: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Lead time (days)
                <input
                  className="mt-1 input w-full"
                  type="number"
                  value={core.leadTimeDays}
                  onChange={(e) => patchCore({ leadTimeDays: e.target.value })}
                />
              </label>
              <label className="sm:col-span-2 flex items-start gap-3 rounded-md border border-border bg-muted/30 px-3 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-zaam-500"
                  checked={core.isImpulse}
                  onChange={(e) => patchCore({ isImpulse: e.target.checked })}
                />
                <span className="text-sm">
                  <span className="font-medium">Impulse product</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Counts toward Sales Analytics impulse mix.
                  </span>
                </span>
              </label>
              <label className="text-sm sm:col-span-2">
                Remarks
                <textarea
                  className="mt-1 input w-full"
                  rows={2}
                  value={core.remarks}
                  onChange={(e) => patchCore({ remarks: e.target.value })}
                />
              </label>
            </div>
          </Card>
        </div>

        {/* RIGHT sidebar */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <SideCard title="Status">
            <select
              className="select w-full"
              value={core.status}
              onChange={(e) =>
                patchCore({ status: e.target.value as ProductCore['status'] })
              }
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="discontinued">Discontinued</option>
            </select>
          </SideCard>

          <SideCard title="Publishing">
            <p className="text-sm text-muted-foreground">
              ERP catalogue is always the source of truth. Map this product to sales channels
              (WooCommerce, Goodtill, B2B) from{' '}
              <Link href="/catalog/channel-mappings" className="text-primary hover:underline">
                Channel mappings
              </Link>
              . POS availability follows warehouse stock.
            </p>
          </SideCard>

          <SideCard title="Product organization">
            <ClassificationSelect
              label="Type / Brand"
              value={core.brandId}
              options={classifications.brand}
              onChange={(brandId) => patchCore({ brandId })}
              placeholder="Brand…"
            />
            <label className="text-sm block">
              Vendor / manufacturer
              <input
                className="mt-1 input w-full"
                value={core.manufacturer}
                onChange={(e) => patchCore({ manufacturer: e.target.value })}
              />
            </label>
            <label className="text-sm block">
              Business unit
              <div className="mt-1">
                <SearchableSelect
                  value={core.businessUnitId}
                  onChange={(businessUnitId) => patchCore({ businessUnitId })}
                  placeholder="Optional…"
                  emptyLabel="None"
                  options={businessUnits.map((bu) => ({
                    value: String(bu.id),
                    label: bu.name,
                    searchText: bu.name
                  }))}
                />
              </div>
            </label>
            {!isEdit && (
              <label className="text-sm block">
                Organisation <span className="text-destructive">*</span>
                <div className="mt-1">
                  <SearchableSelect
                    value={core.organizationId}
                    onChange={async (organizationId) => {
                      patchCore({ organizationId, businessUnitId: '', taxCodeId: '' });
                      await reloadMasters(organizationId);
                    }}
                    required
                    options={organizations.map((org) => ({
                      value: String(org.id),
                      label: org.name,
                      searchText: org.name
                    }))}
                  />
                </div>
              </label>
            )}
          </SideCard>

          <SideCard title="Tax & currency">
            <label className="text-sm block">
              <span className="flex items-center justify-between">
                Tax / VAT
                <a
                  href="/catalog/tax-codes"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <Settings2 className="h-3 w-3" /> Manage
                </a>
              </span>
              <div className="mt-1 flex gap-1">
                <div className="flex-1">
                  <SearchableSelect
                    value={core.taxCodeId}
                    onChange={(taxCodeId) => patchCore({ taxCodeId })}
                    placeholder="Search tax…"
                    emptyLabel="None"
                    options={taxCodes
                      .filter((tc) => tc.status !== 'inactive' || tc.id === core.taxCodeId)
                      .map((tc) => ({
                        value: String(tc.id),
                        label: `${tc.code} — ${tc.name} (${Number((Number(tc.rate) * 100).toFixed(2))}%)`,
                        searchText: `${tc.code} ${tc.name}`
                      }))}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-outline px-2"
                  title="Reload tax codes"
                  onClick={() => reloadMasters(core.organizationId)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </label>
            <label className="text-sm block">
              Currency
              <select
                className="mt-1 select w-full"
                value={core.currency}
                onChange={(e) => patchCore({ currency: e.target.value })}
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </SideCard>

          {isEdit && (
            <SideCard title="Classic editor">
              <p className="text-xs text-muted-foreground">
                Prefer the list modals?{' '}
                <Link href="/catalog/items" className="text-primary hover:underline">
                  Back to products
                </Link>{' '}
                ·{' '}
                <Link
                  href={`/catalog/variants?catalogItemId=${catalogItemId}`}
                  className="text-primary hover:underline"
                >
                  Variants page
                </Link>
              </p>
            </SideCard>
          )}
        </div>
      </div>

      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onConfirm={onMediaPickerConfirm}
        excludeIds={[
          ...media.map((m: any) => String(m.id)),
          ...pendingLibraryMedia.map((m) => m.id)
        ]}
        excludeUrls={[
          ...media.map((m: any) => String(m.url || m.fileUrl || '')),
          ...pendingLibraryMedia.map((m) => m.url)
        ]}
      />
    </div>
  );
}
