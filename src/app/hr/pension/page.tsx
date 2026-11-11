'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ColumnDef } from '@tanstack/react-table';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { RichDataTable } from '@/components/rich-data-table';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import {
  listPensions, listEmployees, listPensionSchemes, createPensionScheme,
  listPensionAssessments, assessPension, enrolPension, optOutPension,
  listPensionContributionExports, createPensionContributionExport,
  pensionContributionExportDownloadUrl,
} from '@/lib/api';
import { employeeName, formatDate, hrApiError, isApiMissing, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { AlertTriangle, ClipboardCheck, Download, PiggyBank, Plus } from 'lucide-react';

type Tab = 'records' | 'schemes' | 'assessments' | 'exports';

export default function PensionPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN', 'FINANCE']);
  const canWrite = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_ADMIN', 'HR_MANAGER']).hasAccess;
  const [loading, setLoading] = useState(true);
  const [apiMissing, setApiMissing] = useState(false);
  const [tab, setTab] = useState<Tab>('records');
  const [items, setItems] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [schemes, setSchemes] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [exports, setExports] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [schemeOpen, setSchemeOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    schemeId: '',
    allowPostponement: false,
    action: 'assess' as 'assess' | 'enrol' | 'opt-out',
    optOutDate: '',
  });
  const [schemeForm, setSchemeForm] = useState({
    name: 'NEST',
    providerCode: 'NEST',
    providerName: 'NEST',
    employeeContributionPct: '5',
    employerContributionPct: '3',
    postponementMonths: '3',
    isDefault: true,
  });
  const [exportForm, setExportForm] = useState({
    periodStart: '',
    periodEnd: '',
    schemeId: '',
  });

  const orgId = session?.user?.organizationId;
  const token = session?.accessToken;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const emp = await listEmployees({ organizationId: orgId });
      setEmployees(emp.data || []);
      try {
        const [pens, sch, ass, exp] = await Promise.all([
          listPensions({ organizationId: orgId }),
          listPensionSchemes({ organizationId: orgId }).catch(() => ({ data: [] })),
          listPensionAssessments({ organizationId: orgId, limit: 100 }).catch(() => ({ data: [] })),
          listPensionContributionExports({ organizationId: orgId }).catch(() => ({ data: [] })),
        ]);
        setItems(pens.data || []);
        setSchemes(sch.data || []);
        setAssessments(ass.data || []);
        setExports(exp.data || []);
        setApiMissing(false);
      } catch (err) {
        if (isApiMissing(err)) {
          setApiMissing(true);
          setItems([]);
        } else {
          toast.error(hrApiError(err, 'Failed to load pensions'));
        }
      }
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

  async function onAction(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.action === 'assess') {
        await assessPension({
          organizationId: orgId,
          employeeId: form.employeeId,
          schemeId: form.schemeId || undefined,
          allowPostponement: form.allowPostponement,
        });
        toast.success('Assessment recorded (rules-based)');
      } else if (form.action === 'enrol') {
        await enrolPension({
          organizationId: orgId,
          employeeId: form.employeeId,
          schemeId: form.schemeId || undefined,
        });
        toast.success('Worker enrolled (after assessment)');
      } else {
        await optOutPension({
          organizationId: orgId,
          employeeId: form.employeeId,
          optOutDate: form.optOutDate || undefined,
        });
        toast.success('Opt-out recorded; re-enrolment due set');
      }
      setOpen(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Action failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onSaveScheme(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await createPensionScheme({
        organizationId: orgId,
        name: schemeForm.name,
        providerCode: schemeForm.providerCode,
        providerName: schemeForm.providerName,
        employeeContributionPct: Number(schemeForm.employeeContributionPct),
        employerContributionPct: Number(schemeForm.employerContributionPct),
        postponementMonths: Number(schemeForm.postponementMonths),
        isDefault: schemeForm.isDefault,
      });
      toast.success('Scheme saved');
      setSchemeOpen(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Scheme save failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onExport(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createPensionContributionExport({
        organizationId: orgId,
        periodStart: exportForm.periodStart,
        periodEnd: exportForm.periodEnd,
        schemeId: exportForm.schemeId || undefined,
      });
      toast.success(`Export ready (${res.data?.rowCount ?? 0} rows) — manual provider upload`);
      setExportOpen(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Export failed'));
    } finally {
      setSaving(false);
    }
  }

  async function downloadExport(id: string) {
    try {
      const url = pensionContributionExportDownloadUrl(id, orgId);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `pension-export-${id}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      toast.error(hrApiError(err, 'Download failed'));
    }
  }

  const enrolled = items.filter((i) => Number(i.enrolled)).length;
  const eligible = items.filter((i) => Number(i.eligible) && !Number(i.enrolled)).length;

  const columns = useMemo<ColumnDef<any>[]>(() => [
    {
      id: 'employee',
      accessorFn: (r) => employeeName(r.employee),
      header: 'Employee',
      cell: ({ row }) => {
        const eid = row.original.employeeId || row.original.employee?.id;
        return eid ? (
          <Link href={`/hr/employees/${eid}`} className="text-[#D4A017] hover:underline font-medium">{employeeName(row.original.employee)}</Link>
        ) : employeeName(row.original.employee);
      },
    },
    { id: 'schemeName', accessorFn: (r) => r.schemeName || '', header: 'Scheme', cell: ({ getValue }) => String(getValue() || '—') },
    {
      id: 'assessment',
      accessorFn: (r) => r.assessmentOutcome || '',
      header: 'Assessment',
      cell: ({ row }) => row.original.assessmentOutcome ? (
        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(row.original.assessmentOutcome)}`}>
          {row.original.assessmentOutcome}
        </span>
      ) : <span className="text-xs text-muted-foreground">Not assessed</span>,
    },
    {
      id: 'contributionPct',
      accessorFn: (r) => (r.contributionPct == null ? null : Number(r.contributionPct)),
      header: 'Employee %',
      cell: ({ getValue }) => (getValue() == null ? '—' : `${getValue()}%`),
    },
    {
      id: 'dates',
      accessorFn: (r) => r.enrolmentDate || r.optOutDate || r.deferralDate || '',
      header: 'Key dates',
      cell: ({ row }) => {
        const r = row.original;
        if (r.optOutDate) return `Opt-out ${formatDate(r.optOutDate)}${r.nextReEnrolmentDue ? ` · re-enrol ${formatDate(r.nextReEnrolmentDue)}` : ''}`;
        if (r.enrolmentDate) return `Enrolled ${formatDate(r.enrolmentDate)}`;
        if (r.deferralDate) return `Deferred to ${formatDate(r.deferralDate)}`;
        return '—';
      },
    },
    {
      id: 'status',
      accessorFn: (r) => (Number(r.enrolled) ? 'Enrolled' : Number(r.eligible) ? 'Eligible' : 'Not eligible'),
      header: 'Status',
      cell: ({ row, getValue }) => (
        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(Number(row.original.enrolled) ? 'enrolled' : Number(row.original.eligible) ? 'eligible' : 'pending')}`}>
          {String(getValue())}
        </span>
      ),
    },
  ], []);

  const assessColumns = useMemo<ColumnDef<any>[]>(() => [
    {
      id: 'employee',
      accessorFn: (r) => employeeName(r.employee),
      header: 'Employee',
      cell: ({ row }) => employeeName(row.original.employee),
    },
    { id: 'outcome', accessorFn: (r) => r.outcome, header: 'Outcome', cell: ({ getValue }) => (
      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(String(getValue()))}`}>{String(getValue())}</span>
    ) },
    { id: 'effectiveFrom', accessorFn: (r) => r.effectiveFrom, header: 'Effective', cell: ({ getValue }) => formatDate(getValue() as string) },
    { id: 'reason', accessorFn: (r) => r.reason || '', header: 'Reason', cell: ({ getValue }) => <span className="text-xs max-w-[320px] inline-block truncate" title={String(getValue())}>{String(getValue())}</span> },
    { id: 'earnings', accessorFn: (r) => r.earningsProxyAnnual, header: 'Earnings proxy', cell: ({ row }) => row.original.earningsProxyAnnual != null ? `£${Number(row.original.earningsProxyAnnual).toLocaleString()}` : '—' },
  ], []);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'records', label: 'Records' },
    { id: 'schemes', label: 'Schemes' },
    { id: 'assessments', label: 'Assessment queue' },
    { id: 'exports', label: 'Contribution export' },
  ];

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Pension" />
        <main className="p-6 md:p-8 space-y-6">
          {apiMissing && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-amber-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div className="text-sm">
                <div className="font-semibold">Pension API not deployed yet</div>
                <div className="text-xs mt-0.5 opacity-80">Run migration 028 and deploy zaam-api.</div>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border/40 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
            Eligibility is assessed from age and earnings proxies with effective dates — not a lone checkbox.
            Contribution CSV is for <strong>manual</strong> provider upload (NEST API deferred).
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-3 text-sm">
              <div className="glass-panel rounded-xl border border-border/40 px-4 py-2">
                Enrolled <span className="font-bold text-emerald-600 ml-1">{enrolled}</span>
              </div>
              <div className="glass-panel rounded-xl border border-border/40 px-4 py-2">
                Eligible not enrolled <span className="font-bold text-amber-600 ml-1">{eligible}</span>
              </div>
            </div>
            {canWrite && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setForm({ employeeId: '', schemeId: schemes.find((s) => s.isDefault)?.id || '', allowPostponement: false, action: 'assess', optOutDate: '' }); setOpen(true); }} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium">
                  <ClipboardCheck size={14} /> Assess / enrol / opt-out
                </button>
                <button type="button" onClick={() => setSchemeOpen(true)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-border/50 text-sm font-medium">
                  <Plus size={14} /> Scheme
                </button>
                <button type="button" onClick={() => setExportOpen(true)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-border/50 text-sm font-medium">
                  <Download size={14} /> Export
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-b border-border/40 pb-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tab === t.id ? 'bg-[#D4A017]/15 text-[#D4A017]' : 'text-muted-foreground hover:bg-muted/40'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loading && <div className="text-muted-foreground text-sm">Loading…</div>}

          {!loading && tab === 'records' && (
            items.length === 0 ? (
              <div className="glass-panel rounded-2xl border border-border/50 p-8 text-center text-sm text-muted-foreground">No pension records yet. Run an assessment first.</div>
            ) : (
              <RichDataTable columns={columns} data={items} searchPlaceholder="Search pensions…" />
            )
          )}

          {!loading && tab === 'schemes' && (
            <div className="space-y-3">
              {schemes.length === 0 && <div className="text-sm text-muted-foreground">No schemes configured.</div>}
              {schemes.map((s) => (
                <div key={s.id} className="glass-panel rounded-xl border border-border/40 px-4 py-3 flex justify-between gap-3">
                  <div>
                    <div className="font-medium text-sm">{s.name} {Number(s.isDefault) ? <span className="text-[10px] uppercase text-[#D4A017] ml-2">Default</span> : null}</div>
                    <div className="text-xs text-muted-foreground">{s.providerName || s.providerCode || '—'} · EE {s.employeeContributionPct}% / ER {s.employerContributionPct}%</div>
                  </div>
                  <div className="text-xs text-muted-foreground">Postpone {s.postponementMonths ?? 0} mo</div>
                </div>
              ))}
            </div>
          )}

          {!loading && tab === 'assessments' && (
            assessments.length === 0 ? (
              <div className="text-sm text-muted-foreground">No assessments yet.</div>
            ) : (
              <RichDataTable columns={assessColumns} data={assessments} searchPlaceholder="Search assessments…" />
            )
          )}

          {!loading && tab === 'exports' && (
            <div className="space-y-3">
              {exports.length === 0 && <div className="text-sm text-muted-foreground">No contribution export batches yet.</div>}
              {exports.map((b) => (
                <div key={b.id} className="glass-panel rounded-xl border border-border/40 px-4 py-3 flex justify-between gap-3 items-center">
                  <div>
                    <div className="font-medium text-sm">{b.fileName || `Batch ${b.id}`}</div>
                    <div className="text-xs text-muted-foreground">{formatDate(b.periodStart)} → {formatDate(b.periodEnd)} · {b.rowCount} rows · EE £{Number(b.totalEmployeeContrib || 0).toFixed(2)} / ER £{Number(b.totalEmployerContrib || 0).toFixed(2)}</div>
                  </div>
                  <button type="button" onClick={() => downloadExport(b.id)} className="inline-flex items-center gap-1 text-xs text-[#D4A017] hover:underline">
                    <Download size={12} /> CSV
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      <HrModal open={open} onClose={() => setOpen(false)} title="Pension assess / enrol / opt-out" icon={PiggyBank}>
        <form onSubmit={onAction} className="space-y-4">
          <HrField label="Action">
            <select className={hrInputClass} value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value as any })}>
              <option value="assess">Assess (rules-based)</option>
              <option value="enrol">Enrol (re-assess then enrol)</option>
              <option value="opt-out">Opt-out</option>
            </select>
          </HrField>
          <HrField label="Employee">
            <select className={hrInputClass} required value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
              <option value="">Select…</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)}</option>)}
            </select>
          </HrField>
          {form.action !== 'opt-out' && (
            <HrField label="Scheme">
              <select className={hrInputClass} value={form.schemeId} onChange={(e) => setForm({ ...form, schemeId: e.target.value })}>
                <option value="">Default / none</option>
                {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </HrField>
          )}
          {form.action === 'assess' && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.allowPostponement} onChange={(e) => setForm({ ...form, allowPostponement: e.target.checked })} />
              Allow postponement if eligible
            </label>
          )}
          {form.action === 'opt-out' && (
            <HrField label="Opt-out date"><input type="date" className={hrInputClass} value={form.optOutDate} onChange={(e) => setForm({ ...form, optOutDate: e.target.value })} /></HrField>
          )}
          <HrModalActions onCancel={() => setOpen(false)} submitLabel="Run" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={schemeOpen} onClose={() => setSchemeOpen(false)} title="Pension scheme" icon={PiggyBank}>
        <form onSubmit={onSaveScheme} className="space-y-4">
          <HrField label="Name"><input className={hrInputClass} required value={schemeForm.name} onChange={(e) => setSchemeForm({ ...schemeForm, name: e.target.value })} /></HrField>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Provider code"><input className={hrInputClass} value={schemeForm.providerCode} onChange={(e) => setSchemeForm({ ...schemeForm, providerCode: e.target.value })} /></HrField>
            <HrField label="Provider name"><input className={hrInputClass} value={schemeForm.providerName} onChange={(e) => setSchemeForm({ ...schemeForm, providerName: e.target.value })} /></HrField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <HrField label="EE %"><input type="number" step="0.1" className={hrInputClass} value={schemeForm.employeeContributionPct} onChange={(e) => setSchemeForm({ ...schemeForm, employeeContributionPct: e.target.value })} /></HrField>
            <HrField label="ER %"><input type="number" step="0.1" className={hrInputClass} value={schemeForm.employerContributionPct} onChange={(e) => setSchemeForm({ ...schemeForm, employerContributionPct: e.target.value })} /></HrField>
            <HrField label="Postpone mo"><input type="number" className={hrInputClass} value={schemeForm.postponementMonths} onChange={(e) => setSchemeForm({ ...schemeForm, postponementMonths: e.target.value })} /></HrField>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={schemeForm.isDefault} onChange={(e) => setSchemeForm({ ...schemeForm, isDefault: e.target.checked })} /> Default scheme</label>
          <HrModalActions onCancel={() => setSchemeOpen(false)} submitLabel="Save" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={exportOpen} onClose={() => setExportOpen(false)} title="Contribution export" icon={Download}>
        <form onSubmit={onExport} className="space-y-4">
          <div className="text-xs text-muted-foreground">Builds a CSV for manual provider upload. No direct NEST/provider API.</div>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Period start"><input type="date" required className={hrInputClass} value={exportForm.periodStart} onChange={(e) => setExportForm({ ...exportForm, periodStart: e.target.value })} /></HrField>
            <HrField label="Period end"><input type="date" required className={hrInputClass} value={exportForm.periodEnd} onChange={(e) => setExportForm({ ...exportForm, periodEnd: e.target.value })} /></HrField>
          </div>
          <HrField label="Scheme (optional)">
            <select className={hrInputClass} value={exportForm.schemeId} onChange={(e) => setExportForm({ ...exportForm, schemeId: e.target.value })}>
              <option value="">All enrolled</option>
              {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </HrField>
          <HrModalActions onCancel={() => setExportOpen(false)} submitLabel="Generate CSV" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
