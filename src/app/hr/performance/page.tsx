'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import {
  listHrKpiCycles,
  createHrKpiCycle,
  listHrPerformanceReviews,
  createHrPerformanceReview,
  shareHrPerformanceReview,
  listEmployees,
  listKpiRecords,
  setKpiRecordVisibility,
} from '@/lib/api';
import { employeeName, formatDate, hrApiError, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { Plus, Share2, Target } from 'lucide-react';

export default function HrPerformancePage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const orgId = session?.user?.organizationId;
  const [tab, setTab] = useState<'reviews' | 'cycles' | 'kpi'>('reviews');
  const [cycles, setCycles] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [kpiRows, setKpiRows] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [openCycle, setOpenCycle] = useState(false);
  const [openReview, setOpenReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cycleForm, setCycleForm] = useState({ name: '', periodStart: '', periodEnd: '', employeeVisible: true });
  const [reviewForm, setReviewForm] = useState({
    employeeId: '',
    cycleId: '',
    summary: '',
    employeeVisibleSummary: '',
    rating: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, r, e, k] = await Promise.all([
        listHrKpiCycles({ organizationId: orgId }),
        listHrPerformanceReviews({ organizationId: orgId, limit: 100 }),
        listEmployees({ organizationId: orgId }),
        listKpiRecords({ limit: 50 }),
      ]);
      setCycles(c.data || []);
      setReviews(r.data || []);
      setEmployees(e.data || []);
      setKpiRows(k.data || []);
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to load performance data'));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    if (!hydrated || !hasAccess) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void load();
  }, [hydrated, hasAccess, session?.accessToken, router, load]);

  async function saveCycle(ev: React.FormEvent) {
    ev.preventDefault();
    setSaving(true);
    try {
      await createHrKpiCycle({ ...cycleForm, organizationId: orgId });
      toast.success('Review cycle created');
      setOpenCycle(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to create cycle'));
    } finally {
      setSaving(false);
    }
  }

  async function saveReview(ev: React.FormEvent) {
    ev.preventDefault();
    setSaving(true);
    try {
      await createHrPerformanceReview({
        employeeId: reviewForm.employeeId,
        cycleId: reviewForm.cycleId || null,
        summary: reviewForm.summary || null,
        employeeVisibleSummary: reviewForm.employeeVisibleSummary || null,
        rating: reviewForm.rating ? Number(reviewForm.rating) : null,
        organizationId: orgId,
      });
      toast.success('Review draft created');
      setOpenReview(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to create review'));
    } finally {
      setSaving(false);
    }
  }

  async function share(id: string) {
    try {
      await shareHrPerformanceReview(id);
      toast.success('Shared with employee (visible subset)');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Share failed'));
    }
  }

  async function toggleKpiVisibility(row: any) {
    try {
      await setKpiRecordVisibility(row.id, { employeeVisible: !row.employeeVisible });
      toast.success(row.employeeVisible ? 'Hidden from employee' : 'Shared with employee');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Visibility update failed'));
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="Performance & KPI cycles" />
        <main className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {(['reviews', 'cycles', 'kpi'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`h-9 px-3 rounded-xl text-sm ${
                    tab === t ? 'bg-[#D4A017] text-white' : 'bg-muted'
                  }`}
                >
                  {t === 'reviews' ? 'Reviews' : t === 'cycles' ? 'Cycles' : 'KPI share'}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpenCycle(true)} className="h-9 px-3 rounded-xl border text-sm inline-flex items-center gap-1">
                <Plus size={14} /> Cycle
              </button>
              <button type="button" onClick={() => setOpenReview(true)} className="h-9 px-3 rounded-xl bg-[#D4A017] text-white text-sm inline-flex items-center gap-1">
                <Plus size={14} /> Review
              </button>
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : tab === 'cycles' ? (
            <div className="rounded-2xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">Name</th>
                    <th className="p-3">Period</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Employee visible</th>
                  </tr>
                </thead>
                <tbody>
                  {cycles.map((c) => (
                    <tr key={c.id} className="border-t">
                      <td className="p-3">{c.name}</td>
                      <td className="p-3">{formatDate(c.periodStart)} → {formatDate(c.periodEnd)}</td>
                      <td className="p-3">{c.status}</td>
                      <td className="p-3">{c.employeeVisible ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'kpi' ? (
            <div className="rounded-2xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">KPI</th>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Period</th>
                    <th className="p-3">Actual</th>
                    <th className="p-3">Shared</th>
                  </tr>
                </thead>
                <tbody>
                  {kpiRows.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-3">{r.kpiDefinition?.kpiName || '—'}</td>
                      <td className="p-3">{employeeName(r.employee)}</td>
                      <td className="p-3">{formatDate(r.periodStart)}</td>
                      <td className="p-3">{r.actualValue}</td>
                      <td className="p-3">
                        <button type="button" onClick={() => void toggleKpiVisibility(r)} className="text-xs underline">
                          {r.employeeVisible ? 'Visible — hide' : 'Hidden — share'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Cycle</th>
                    <th className="p-3">Rating</th>
                    <th className="p-3">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-3">{employeeName(r.employee)}</td>
                      <td className="p-3">{r.cycle?.name || '—'}</td>
                      <td className="p-3">{r.rating ?? '—'}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${statusBadgeClass(r.status)}`}>{r.status}</span>
                      </td>
                      <td className="p-3 text-right">
                        {r.status === 'draft' && (
                          <button type="button" onClick={() => void share(r.id)} className="inline-flex items-center gap-1 text-xs text-[#D4A017]">
                            <Share2 size={12} /> Share
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {reviews.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted-foreground">
                        <Target className="mx-auto mb-2 opacity-40" /> No reviews yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      <HrModal open={openCycle} onClose={() => setOpenCycle(false)} title="New KPI / review cycle">
        <form onSubmit={saveCycle} className="space-y-3">
          <HrField label="Name">
            <input className={hrInputClass} required value={cycleForm.name} onChange={(e) => setCycleForm({ ...cycleForm, name: e.target.value })} />
          </HrField>
          <HrField label="Period start">
            <input className={hrInputClass} type="date" required value={cycleForm.periodStart} onChange={(e) => setCycleForm({ ...cycleForm, periodStart: e.target.value })} />
          </HrField>
          <HrField label="Period end">
            <input className={hrInputClass} type="date" required value={cycleForm.periodEnd} onChange={(e) => setCycleForm({ ...cycleForm, periodEnd: e.target.value })} />
          </HrField>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cycleForm.employeeVisible} onChange={(e) => setCycleForm({ ...cycleForm, employeeVisible: e.target.checked })} />
            Employee-visible cycle
          </label>
          <HrModalActions onCancel={() => setOpenCycle(false)} submitLabel="Create cycle" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={openReview} onClose={() => setOpenReview(false)} title="New performance review">
        <form onSubmit={saveReview} className="space-y-3">
          <HrField label="Employee">
            <select className={hrInputClass} required value={reviewForm.employeeId} onChange={(e) => setReviewForm({ ...reviewForm, employeeId: e.target.value })}>
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{employeeName(e)}</option>
              ))}
            </select>
          </HrField>
          <HrField label="Cycle" hint={cycles.length === 0 ? 'No cycles yet — use the Cycles tab → New cycle first.' : undefined}>
            <select className={hrInputClass} value={reviewForm.cycleId} onChange={(e) => setReviewForm({ ...reviewForm, cycleId: e.target.value })}>
              <option value="">None</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </HrField>
          <HrField label="Internal summary">
            <textarea className={hrTextareaClass} rows={3} value={reviewForm.summary} onChange={(e) => setReviewForm({ ...reviewForm, summary: e.target.value })} />
          </HrField>
          <HrField label="Employee-visible summary">
            <textarea className={hrTextareaClass} rows={2} value={reviewForm.employeeVisibleSummary} onChange={(e) => setReviewForm({ ...reviewForm, employeeVisibleSummary: e.target.value })} />
          </HrField>
          <HrField label="Rating">
            <input className={hrInputClass} type="number" step="0.1" value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setOpenReview(false)} submitLabel="Create review" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
