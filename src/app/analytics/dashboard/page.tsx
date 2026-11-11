'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ColumnDef } from '@tanstack/react-table';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Download,
  FileText,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  TrendingUp,
  Zap
} from 'lucide-react';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { RichDataTable } from '@/components/rich-data-table';
import { DateRangeFilter, rangeForPreset, type DateRange } from '@/components/date-range-filter';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import {
  getSalesAnalyticsByChannel,
  getSalesAnalyticsByProduct,
  getSalesAnalyticsByStore,
  getSalesAnalyticsFilters,
  getSalesAnalyticsImpulse,
  getSalesAnalyticsOverview,
  getSalesAnalyticsTimeseries,
  type SalesAnalyticsGrain,
  type SalesBreakdownRow,
  type SalesFiltersPayload,
  type SalesImpulsePayload,
  type SalesOverview,
  type SalesTimeseriesPoint
} from '@/lib/api';

const GOLD = '#D4A017';
const GOLD_SOFT = '#E5B84A';
const TEAL = '#0d9488';
const SLATE = '#64748b';
const COLORS = [GOLD, TEAL, '#3b82f6', '#8b5cf6', '#f97316', GOLD_SOFT, SLATE, '#ef4444'];
const tooltipStyle = {
  backgroundColor: 'hsl(var(--card))',
  borderColor: 'hsl(var(--border))',
  borderRadius: '8px'
};

const gbp = (n: number | null | undefined) =>
  n == null || Number.isNaN(Number(n))
    ? '—'
    : `£${Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qty = (n: number | null | undefined) =>
  n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-GB');
const pct = (n: number | null | undefined) => {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  // API may send 0–1 share or 0–100 percent
  const normalized = v > 0 && v <= 1 ? v * 100 : v;
  return `${normalized.toFixed(1)}%`;
};

type SectionStatus = 'ok' | 'missing' | 'error' | 'empty';

function asRows(payload: unknown): SalesBreakdownRow[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as SalesBreakdownRow[];
  const obj = payload as { rows?: SalesBreakdownRow[]; data?: SalesBreakdownRow[]; items?: SalesBreakdownRow[] };
  return obj.rows || obj.data || obj.items || [];
}

function asSeries(payload: unknown): SalesTimeseriesPoint[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as SalesTimeseriesPoint[];
  const obj = payload as { points?: SalesTimeseriesPoint[]; series?: SalesTimeseriesPoint[]; data?: SalesTimeseriesPoint[] };
  return obj.points || obj.series || obj.data || [];
}

function rowName(row: SalesBreakdownRow) {
  return String(row.name || row.label || row.channel || row.sku || row.key || row.id || 'Unknown');
}

function seriesLabel(p: SalesTimeseriesPoint) {
  return String(p.label || p.period || p.date || '');
}

function DeltaHint({
  mom,
  wow
}: {
  mom?: number | null;
  wow?: number | null;
}) {
  if (mom == null && wow == null) {
    return <span className="text-xs text-muted-foreground">vs prior period</span>;
  }
  const Chip = ({ label, value }: { label: string; value: number }) => {
    const up = value >= 0;
    const Icon = up ? ArrowUpRight : ArrowDownRight;
    return (
      <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${up ? 'text-emerald-600' : 'text-red-600'}`}>
        <Icon size={13} />
        {Math.abs(value).toFixed(1)}% {label}
      </span>
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {mom != null && <Chip label="MoM" value={mom} />}
      {wow != null && <Chip label="WoW" value={wow} />}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  loading
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  icon: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-4 md:p-5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="p-2 rounded-lg bg-muted text-primary">{icon}</div>
      </div>
      <div className="text-2xl md:text-3xl font-bold tracking-tight">{loading ? '…' : value}</div>
      {hint}
    </div>
  );
}

function Panel({
  title,
  children,
  status,
  error,
  onRetry,
  actions
}: {
  title: string;
  children: React.ReactNode;
  status: SectionStatus;
  error?: string | null;
  onRetry?: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border/50 bg-card/50 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border/40">
        <h2 className="text-sm font-semibold uppercase tracking-wider truncate">{title}</h2>
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      </div>
      <div className="p-5">
        {status === 'missing' && (
          <div className="flex items-start gap-2 text-sm text-muted-foreground py-6">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>This chart is not available yet (API endpoint pending).</span>
          </div>
        )}
        {status === 'error' && (
          <div className="flex flex-col items-start gap-3 py-4">
            <div className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error || 'Failed to load this section.'}</span>
            </div>
            {onRetry && (
              <button type="button" className="btn btn-ghost text-xs inline-flex items-center gap-1.5" onClick={onRetry}>
                <RefreshCw size={14} /> Retry
              </button>
            )}
          </div>
        )}
        {status === 'empty' && (
          <div className="text-sm text-muted-foreground py-8 text-center">
            No sales for this filter set. Try widening the date range or clearing filters.
          </div>
        )}
        {status === 'ok' && children}
      </div>
    </section>
  );
}

function MultiCheck({
  label,
  options,
  values,
  onChange,
  emptyLabel = 'All'
}: {
  label: string;
  options: { value: string; label: string }[];
  values: string[];
  onChange: (next: string[]) => void;
  emptyLabel?: string;
}) {
  const summary =
    values.length === 0
      ? emptyLabel
      : values.length === 1
        ? options.find((o) => o.value === values[0])?.label || values[0]
        : `${values.length} selected`;
  return (
    <details className="relative group">
      <summary className="list-none cursor-pointer select-none rounded-xl border border-border bg-card/60 px-3 py-2 text-xs font-medium min-w-[140px] flex items-center justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <span className="truncate max-w-[120px]">{summary}</span>
      </summary>
      <div className="absolute z-30 mt-1 w-64 max-h-56 overflow-auto rounded-xl border border-border bg-card shadow-lg p-2 space-y-1">
        <button
          type="button"
          className="w-full text-left text-xs px-2 py-1.5 rounded-lg hover:bg-muted"
          onClick={() => onChange([])}
        >
          {emptyLabel}
        </button>
        {options.length === 0 && (
          <div className="px-2 py-2 text-xs text-muted-foreground">No options from filters API.</div>
        )}
        {options.map((o) => {
          const checked = values.includes(o.value);
          return (
            <label key={o.value} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-muted text-xs cursor-pointer">
              <input
                type="checkbox"
                className="accent-primary"
                checked={checked}
                onChange={() => {
                  onChange(checked ? values.filter((v) => v !== o.value) : [...values, o.value]);
                }}
              />
              <span className="truncate">{o.label}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}

export default function AnalyticsDashboard() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'FINANCE']);

  const [range, setRange] = useState<DateRange>(() => rangeForPreset('30d'));
  const [grain, setGrain] = useState<SalesAnalyticsGrain>('day');
  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [channels, setChannels] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [impulse, setImpulse] = useState<'all' | 'true' | 'false'>('all');

  const [filterOpts, setFilterOpts] = useState<SalesFiltersPayload | null>(null);
  const [overview, setOverview] = useState<SalesOverview | null>(null);
  const [timeseries, setTimeseries] = useState<SalesTimeseriesPoint[]>([]);
  const [byStore, setByStore] = useState<SalesBreakdownRow[]>([]);
  const [byChannel, setByChannel] = useState<SalesBreakdownRow[]>([]);
  const [byProduct, setByProduct] = useState<SalesBreakdownRow[]>([]);
  const [impulseData, setImpulseData] = useState<SalesImpulsePayload | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string | null>>({});
  const [sectionMissing, setSectionMissing] = useState<Record<string, boolean>>({});

  const baseQuery = useMemo(() => {
    const organizationId = session?.user?.organizationId;
    return {
      from: range.from,
      to: range.to,
      organizationId,
      locationId: storeIds.length ? storeIds : undefined,
      channel: channels.length ? channels : undefined,
      categoryId: categoryIds.length ? categoryIds : undefined,
      productId: productIds.length ? productIds : undefined,
      impulse
    };
  }, [range.from, range.to, session?.user?.organizationId, storeIds, channels, categoryIds, productIds, impulse]);

  const loadAll = useCallback(async () => {
    if (!session?.accessToken) return;
    setLoading(true);
    setGlobalError(null);
    const missing: Record<string, boolean> = {};
    const errors: Record<string, string | null> = {};

    const settle = async <T,>(
      key: string,
      promise: Promise<{ data: T } | null>
    ): Promise<T | null> => {
      try {
        const res = await promise;
        if (res == null) {
          missing[key] = true;
          return null;
        }
        return res.data ?? null;
      } catch (e: any) {
        errors[key] = e?.response?.data?.error?.message || e?.message || 'Request failed';
        return null;
      }
    };

    try {
      const [filtersRes, overviewRes, tsRes, storeRes, channelRes, productRes, impulseRes] = await Promise.all([
        settle('filters', getSalesAnalyticsFilters(baseQuery)),
        settle('overview', getSalesAnalyticsOverview(baseQuery)),
        settle('timeseries', getSalesAnalyticsTimeseries({ ...baseQuery, grain })),
        settle('byStore', getSalesAnalyticsByStore(baseQuery)),
        settle('byChannel', getSalesAnalyticsByChannel(baseQuery)),
        settle('byProduct', getSalesAnalyticsByProduct({ ...baseQuery, limit: 100, sort: 'revenue', order: 'desc' })),
        settle('impulse', getSalesAnalyticsImpulse(baseQuery))
      ]);

      setFilterOpts(filtersRes);
      setOverview(overviewRes);
      setTimeseries(asSeries(tsRes));
      setByStore(asRows(storeRes));
      setByChannel(asRows(channelRes));
      setByProduct(asRows(productRes));
      setImpulseData(impulseRes);

      // If every sales endpoint is missing, surface a single banner.
      const salesKeys = ['overview', 'timeseries', 'byStore', 'byChannel', 'byProduct', 'impulse'];
      if (salesKeys.every((k) => missing[k])) {
        setGlobalError(
          'Sales analytics API is not available yet. KPI endpoints under /api/analytics/sales/* are still being rolled out.'
        );
      }
    } catch (e: any) {
      setGlobalError(e?.response?.data?.error?.message || e?.message || 'Failed to load sales dashboard');
    } finally {
      setSectionMissing(missing);
      setSectionErrors(errors);
      setLoading(false);
    }
  }, [session?.accessToken, baseQuery, grain]);

  useEffect(() => {
    if (!hydrated || !hasAccess) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void loadAll();
  }, [hydrated, hasAccess, router, session?.accessToken, loadAll, refreshKey]);

  const storeOptions = useMemo(() => {
    const list = filterOpts?.stores || filterOpts?.locations || [];
    return list.map((s) => ({ value: String(s.id), label: String(s.name || s.code || s.id) }));
  }, [filterOpts]);

  const channelOptions = useMemo(() => {
    const list = filterOpts?.channels || [];
    return list.map((c) =>
      typeof c === 'string'
        ? { value: c, label: c }
        : { value: String(c.id || c.code || c.name), label: String(c.name || c.code || c.id) }
    );
  }, [filterOpts]);

  const categoryOptions = useMemo(() => {
    const list = filterOpts?.categories || [];
    return list.map((c) => ({ value: String(c.id), label: String(c.name || c.code || c.id) }));
  }, [filterOpts]);

  const productOptions = useMemo(() => {
    const list = filterOpts?.products || [];
    return list.map((p) => ({ value: String(p.id), label: String(p.name || p.code || p.id) }));
  }, [filterOpts]);

  const deltas = overview?.deltas || overview?.mom || null;
  const wowBlock = overview?.wow || null;
  const revenue = overview?.revenue ?? overview?.gmv ?? null;
  const transactions = overview?.transactions ?? overview?.orders ?? null;
  const units = overview?.units ?? null;
  const aov = overview?.aov ?? null;
  const impulseShare = overview?.impulseShare ?? overview?.impulsePct ?? impulseData?.impulseShare ?? impulseData?.impulsePct ?? null;

  const timeline = useMemo(
    () =>
      timeseries.map((p) => ({
        label: seriesLabel(p),
        revenue: Number(p.revenue || 0),
        transactions: Number(p.transactions ?? p.orders ?? 0),
        units: Number(p.units || 0)
      })),
    [timeseries]
  );

  const storeChart = useMemo(
    () =>
      [...byStore]
        .sort((a, b) => Number(b.revenue || 0) - Number(a.revenue || 0))
        .slice(0, 12)
        .map((r) => ({ name: rowName(r), revenue: Number(r.revenue || 0), units: Number(r.units ?? r.quantity ?? 0) })),
    [byStore]
  );

  const channelChart = useMemo(
    () =>
      [...byChannel]
        .sort((a, b) => Number(b.revenue || 0) - Number(a.revenue || 0))
        .map((r) => ({ name: rowName(r), revenue: Number(r.revenue || 0), transactions: Number(r.transactions ?? r.orders ?? 0) })),
    [byChannel]
  );

  const impulseMix = useMemo(() => {
    if (impulseData?.mix?.length) {
      return impulseData.mix.map((m) => ({
        name: m.name,
        value: Number(m.revenue ?? m.value ?? m.units ?? 0)
      }));
    }
    const impulseRev = Number(impulseData?.impulseRevenue ?? 0);
    const nonImpulseRev = Number(impulseData?.nonImpulseRevenue ?? 0);
    if (impulseRev === 0 && nonImpulseRev === 0 && impulseShare != null) {
      const share = Number(impulseShare);
      const pctShare = share > 0 && share <= 1 ? share * 100 : share;
      return [
        { name: 'Impulse', value: pctShare },
        { name: 'Core', value: Math.max(0, 100 - pctShare) }
      ];
    }
    if (impulseRev === 0 && nonImpulseRev === 0) return [];
    return [
      { name: 'Impulse', value: impulseRev },
      { name: 'Core', value: nonImpulseRev }
    ];
  }, [impulseData, impulseShare]);

  const productColumns = useMemo<ColumnDef<SalesBreakdownRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Product',
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="font-medium truncate">{rowName(row.original)}</div>
            {row.original.sku ? <div className="text-xs text-muted-foreground">{String(row.original.sku)}</div> : null}
          </div>
        )
      },
      {
        id: 'units',
        header: 'Sold qty',
        accessorFn: (r) => Number(r.units ?? r.quantity ?? 0),
        cell: ({ getValue }) => qty(getValue<number>())
      },
      {
        id: 'revenue',
        header: 'Revenue',
        accessorFn: (r) => Number(r.revenue ?? 0),
        cell: ({ getValue }) => gbp(getValue<number>())
      },
      {
        id: 'transactions',
        header: 'Txns',
        accessorFn: (r) => Number(r.transactions ?? r.orders ?? 0),
        cell: ({ getValue }) => qty(getValue<number>())
      },
      {
        id: 'aov',
        header: 'AOV',
        accessorFn: (r) => Number(r.aov ?? 0),
        cell: ({ getValue }) => gbp(getValue<number>())
      }
    ],
    []
  );

  const statusFor = (key: string, rows: unknown[] | null | undefined, hasPayload = true): SectionStatus => {
    if (sectionMissing[key]) return 'missing';
    if (sectionErrors[key]) return 'error';
    if (loading) return 'ok'; // children show skeletons via empty charts; keep panel body
    if (!hasPayload && (rows == null || rows.length === 0)) return 'empty';
    if (Array.isArray(rows) && rows.length === 0) return 'empty';
    return 'ok';
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen app-surface">
        <Sidebar />
        <div className="flex flex-col overflow-hidden lg:ml-[280px]">
          <Header title="Analytics · Sales" />
          <main className="flex-1 overflow-auto p-4 md:p-6">
            <div className="text-muted-foreground animate-pulse">Loading…</div>
          </main>
        </div>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen app-surface">
        <Sidebar />
        <div className="flex flex-col overflow-hidden lg:ml-[280px]">
          <Header title="Analytics · Sales" />
          <main className="flex-1 overflow-auto p-4 md:p-6">
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <h2 className="text-2xl font-bold mb-2 text-destructive">Access Denied</h2>
                <p className="text-muted-foreground">You do not have permission to view the Analytics Dashboard.</p>
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="Analytics · Sales" />
        <main className="flex-1 overflow-auto p-4 md:p-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Sales command center</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Revenue, transactions, impulse mix, and product performance
                {overview?.asOf ? ` · updated ${new Date(String(overview.asOf)).toLocaleTimeString('en-GB')}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-ghost text-xs inline-flex items-center gap-1.5"
                onClick={() => setRefreshKey((k) => k + 1)}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
              <Link href="/analytics/reports" className="btn btn-ghost text-xs inline-flex items-center gap-1.5">
                <FileText size={14} /> Reports
              </Link>
            </div>
          </div>

          {/* Filters */}
          <div className="rounded-2xl border border-border/50 bg-card/40 p-4 space-y-3">
            <DateRangeFilter
              value={range}
              onChange={setRange}
              presets={['today', '7d', '30d', 'mtd', 'qtd', 'ytd']}
            />
            <div className="flex flex-wrap items-center gap-2">
              <MultiCheck label="Store" options={storeOptions} values={storeIds} onChange={setStoreIds} emptyLabel="All stores" />
              <MultiCheck label="Channel" options={channelOptions} values={channels} onChange={setChannels} emptyLabel="All channels" />
              <MultiCheck
                label="Category"
                options={categoryOptions}
                values={categoryIds}
                onChange={setCategoryIds}
                emptyLabel="All categories"
              />
              <MultiCheck
                label="Product"
                options={productOptions}
                values={productIds}
                onChange={setProductIds}
                emptyLabel="All products"
              />
              <div className="inline-flex rounded-xl border border-border bg-card/60 p-1">
                {(
                  [
                    { id: 'all', label: 'All sales' },
                    { id: 'true', label: 'Impulse only' },
                    { id: 'false', label: 'Core only' }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setImpulse(opt.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      impulse === opt.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {globalError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{globalError}</span>
            </div>
          )}

          {/* KPI strip */}
          <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
            <KpiCard
              label="Revenue"
              value={gbp(revenue)}
              loading={loading && !overview}
              icon={<TrendingUp size={16} />}
              hint={
                <DeltaHint
                  mom={deltas?.revenueMom ?? deltas?.mom ?? deltas?.revenueChangePct}
                  wow={wowBlock?.revenueWow ?? wowBlock?.wow ?? deltas?.revenueWow}
                />
              }
            />
            <KpiCard
              label="Transactions"
              value={qty(transactions)}
              loading={loading && !overview}
              icon={<ShoppingBag size={16} />}
              hint={
                <DeltaHint
                  mom={deltas?.transactionsMom}
                  wow={wowBlock?.transactionsWow ?? deltas?.transactionsWow}
                />
              }
            />
            <KpiCard
              label="Units"
              value={qty(units)}
              loading={loading && !overview}
              icon={<Package size={16} />}
              hint={<DeltaHint mom={deltas?.unitsMom} wow={wowBlock?.unitsWow ?? deltas?.unitsWow} />}
            />
            <KpiCard
              label="AOV"
              value={gbp(aov)}
              loading={loading && !overview}
              icon={<Store size={16} />}
              hint={<DeltaHint mom={deltas?.aovMom} wow={wowBlock?.aovWow ?? deltas?.aovWow} />}
            />
            <KpiCard
              label="Impulse share"
              value={pct(impulseShare)}
              loading={loading && !overview && !impulseData}
              icon={<Zap size={16} />}
              hint={
                <DeltaHint
                  mom={deltas?.impulseShareMom}
                  wow={wowBlock?.impulseShareWow ?? deltas?.impulseShareWow}
                />
              }
            />
            <KpiCard
              label="Refunds"
              value={gbp(overview?.refunds ?? null)}
              loading={loading && !overview}
              icon={<ArrowDownRight size={16} />}
              hint={<span className="text-xs text-muted-foreground">In period</span>}
            />
          </div>

          {/* Timeseries */}
          <Panel
            title="Sales over time"
            status={statusFor('timeseries', timeline)}
            error={sectionErrors.timeseries}
            onRetry={() => setRefreshKey((k) => k + 1)}
            actions={
              <div className="inline-flex rounded-lg border border-border p-0.5">
                {(['day', 'week', 'month'] as SalesAnalyticsGrain[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGrain(g)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize ${
                      grain === g ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            }
          >
            <div className="h-[280px] w-full">
              {loading && timeline.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground animate-pulse">Loading chart…</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeline} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="salesRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={GOLD} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={GOLD} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      yAxisId="rev"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `£${Number(v).toLocaleString('en-GB', { notation: 'compact' })}`}
                      width={52}
                    />
                    <YAxis
                      yAxisId="txn"
                      orientation="right"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={40}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: any, name: any) =>
                        name === 'revenue' ? gbp(Number(value)) : qty(Number(value))
                      }
                    />
                    <Legend />
                    <Area
                      yAxisId="rev"
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke={GOLD}
                      fill="url(#salesRev)"
                      strokeWidth={2}
                    />
                    <Area
                      yAxisId="txn"
                      type="monotone"
                      dataKey="transactions"
                      name="Transactions"
                      stroke={TEAL}
                      fill="transparent"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </Panel>

          <div className="grid gap-6 grid-cols-1 xl:grid-cols-2">
            <Panel
              title="Sales by store"
              status={statusFor('byStore', storeChart)}
              error={sectionErrors.byStore}
              onRetry={() => setRefreshKey((k) => k + 1)}
            >
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={storeChart} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                    <XAxis type="number" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `£${Number(v).toLocaleString('en-GB', { notation: 'compact' })}`} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => gbp(Number(v))} />
                    <Bar dataKey="revenue" name="Revenue" radius={[0, 6, 6, 0]} fill={GOLD} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Sales by channel"
              status={statusFor('byChannel', channelChart)}
              error={sectionErrors.byChannel}
              onRetry={() => setRefreshKey((k) => k + 1)}
            >
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={channelChart} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `£${Number(v).toLocaleString('en-GB', { notation: 'compact' })}`} width={48} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => gbp(Number(v))} />
                    <Bar dataKey="revenue" name="Revenue" radius={[6, 6, 0, 0]}>
                      {channelChart.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-6 grid-cols-1 xl:grid-cols-3">
            <Panel
              title="Impulse mix"
              status={statusFor('impulse', impulseMix, !!impulseData)}
              error={sectionErrors.impulse}
              onRetry={() => setRefreshKey((k) => k + 1)}
            >
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={impulseMix} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                      {impulseMix.map((_, i) => (
                        <Cell key={i} fill={i === 0 ? GOLD : SLATE} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: any) => {
                        const isPct =
                          impulseMix.length === 2 &&
                          impulseData?.impulseRevenue == null &&
                          impulseData?.nonImpulseRevenue == null;
                        return isPct ? `${Number(v).toFixed(1)}%` : gbp(Number(v));
                      }}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div>Impulse revenue: <span className="text-foreground font-medium">{gbp(impulseData?.impulseRevenue)}</span></div>
                <div>Core revenue: <span className="text-foreground font-medium">{gbp(impulseData?.nonImpulseRevenue)}</span></div>
              </div>
            </Panel>

            <div className="xl:col-span-2">
              <Panel
                title="Top products"
                status={statusFor('byProduct', byProduct)}
                error={sectionErrors.byProduct}
                onRetry={() => setRefreshKey((k) => k + 1)}
              >
                <RichDataTable
                  columns={productColumns}
                  data={byProduct}
                  searchPlaceholder="Search products…"
                  defaultSort={false}
                  initialSorting={[{ id: 'revenue', desc: true }]}
                  emptyMessage="No products sold in this period."
                />
              </Panel>
            </div>
          </div>

          {/* Hub links */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link href="/analytics/reports" className="p-5 rounded-2xl border border-border bg-card hover:border-primary/40 transition-colors">
              <FileText className="h-7 w-7 mb-3 text-primary" />
              <h3 className="font-semibold mb-1">Sales report templates</h3>
              <p className="text-sm text-muted-foreground">
                Run sales-by-day, top products, and orders datasets from the report library.
              </p>
            </Link>
            <Link href="/analytics/scheduled-reports" className="p-5 rounded-2xl border border-border bg-card hover:border-primary/40 transition-colors">
              <CalendarClock className="h-7 w-7 mb-3 text-primary" />
              <h3 className="font-semibold mb-1">Scheduled deliveries</h3>
              <p className="text-sm text-muted-foreground">Automate weekly sales packs to finance and store leads.</p>
            </Link>
            <Link href="/analytics/exports" className="p-5 rounded-2xl border border-border bg-card hover:border-primary/40 transition-colors">
              <Download className="h-7 w-7 mb-3 text-primary" />
              <h3 className="font-semibold mb-1">Raw exports</h3>
              <p className="text-sm text-muted-foreground">Pull order and line-level CSVs for deeper analysis.</p>
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
