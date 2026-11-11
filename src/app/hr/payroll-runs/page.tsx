'use client';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { RichDataTable } from '@/components/rich-data-table';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import { useApiAccess } from '@/hooks/use-api-access';
import {
  listPayrollRuns,
  createPayrollRun,
  listPayrollLines,
  listBusinessUnits,
  preparePayrollRun,
  approvePayrollRun,
  submitPayrollRti,
  listPayrollSubmissions,
  generatePayrollPaymentFile,
  postPayrollFinance,
  reversePayrollRun,
  getPayrollRunReconciliation,
  getPayrollPaymentReconciliation,
  rebuildPayrollPaymentReconciliation,
  getHrPayrollProvider,
} from '@/lib/api';
import { employeeName, formatDate, formatMoney, hrApiError, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Landmark,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Undo2,
} from 'lucide-react';

type Run = {
  id: string;
  payrollNumber: string;
  periodStart: string;
  periodEnd: string;
  paymentDate: string;
  totalGross: number;
  totalNet: number;
  currency: string;
  employeeCount: number;
  status: string;
  preparedAt?: string | null;
  rtiLastStatus?: string | null;
  reversedAt?: string | null;
  prepareExceptionsJson?: any[] | null;
};

export default function PayrollRunsWorkflowPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'FINANCE', 'HR_MANAGER', 'HR_ADMIN']);
  const { can } = useApiAccess();
  const canWrite = can('POST', '/api/hr/payroll-runs');

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Run[]>([]);
  const [bus, setBus] = useState<any[]>([]);
  const [provider, setProvider] = useState<any>(null);
  const [selected, setSelected] = useState<Run | null>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [hoursRecon, setHoursRecon] = useState<any>(null);
  const [paymentRecon, setPaymentRecon] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState('');
  const [form, setForm] = useState({
    organizationId: '',
    businessUnitId: '',
    payrollNumber: '',
    periodStart: '',
    periodEnd: '',
    paymentDate: '',
    currency: 'GBP',
  });

  const orgId = session?.user?.organizationId;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, p] = await Promise.all([
        listPayrollRuns({ organizationId: orgId }),
        getHrPayrollProvider({ organizationId: orgId }).catch(() => ({ data: null })),
      ]);
      setItems(r.data || []);
      setProvider(p.data || null);
      if (orgId) {
        setForm((f) => ({ ...f, organizationId: orgId }));
        try {
          const bu = await listBusinessUnits(orgId);
          setBus(bu.data || []);
        } catch {
          setBus([]);
        }
      }
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to load payroll runs'));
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

  const openRun = useCallback(async (run: Run) => {
    setSelected(run);
    setExceptions(Array.isArray(run.prepareExceptionsJson) ? run.prepareExceptionsJson : []);
    try {
      const [pl, subs, hr, pr] = await Promise.all([
        listPayrollLines({ payrollRunId: run.id }),
        listPayrollSubmissions(run.id).catch(() => ({ data: [] })),
        getPayrollRunReconciliation(run.id).catch(() => ({ data: null })),
        getPayrollPaymentReconciliation(run.id).catch(() => ({ data: null })),
      ]);
      setLines(pl.data || []);
      setSubmissions(subs.data || []);
      setHoursRecon(hr.data);
      setPaymentRecon(pr.data);
    } catch {
      setLines([]);
      setSubmissions([]);
    }
  }, []);

  async function refreshSelected() {
    if (!selected) return;
    const res = await listPayrollRuns({ organizationId: orgId });
    setItems(res.data || []);
    const updated = (res.data || []).find((r: Run) => r.id === selected.id);
    if (updated) await openRun(updated);
  }

  async function runAction(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
      toast.success(label);
      await refreshSelected();
      await load();
    } catch (err) {
      toast.error(hrApiError(err, `${label} failed`));
    } finally {
      setBusy(null);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy('create');
    try {
      await createPayrollRun(form);
      toast.success('Payroll run created');
      setShowCreate(false);
      await load();
    } catch (err) {
      toast.error(hrApiError(err, 'Create failed'));
    } finally {
      setBusy(null);
    }
  }

  const columns = useMemo<ColumnDef<Run>[]>(
    () => [
      { accessorKey: 'payrollNumber', header: 'Run #' },
      {
        header: 'Period',
        cell: ({ row }) =>
          `${formatDate(row.original.periodStart)} – ${formatDate(row.original.periodEnd)}`,
      },
      {
        header: 'Gross',
        cell: ({ row }) => formatMoney(row.original.totalGross, row.original.currency),
      },
      {
        header: 'Net',
        cell: ({ row }) => formatMoney(row.original.totalNet, row.original.currency),
      },
      { accessorKey: 'employeeCount', header: 'Staff' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(row.original.status)}`}
          >
            {row.original.status}
            {row.original.reversedAt ? ' · reversed' : ''}
          </span>
        ),
      },
      {
        header: 'RTI',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.rtiLastStatus || '—'}</span>
        ),
      },
      {
        id: 'open',
        cell: ({ row }) => (
          <button
            type="button"
            className="text-xs text-[#D4A017] hover:underline"
            onClick={() => void openRun(row.original)}
          >
            Workflow
          </button>
        ),
      },
    ],
    [openRun]
  );

  const providerConfigured = Boolean(provider?.rtiCapable);
  const illustrativeBanner = !providerConfigured;

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Payroll runs" />
        <main className="p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">Payroll workflow</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Prepare → review exceptions → approve → RTI → payment file → finance post
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/hr/payroll/settings"
                className="h-10 px-4 rounded-xl bg-muted text-sm font-medium inline-flex items-center"
              >
                Provider settings
              </Link>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium"
                >
                  <Plus size={14} /> New run
                </button>
              )}
            </div>
          </div>

          {illustrativeBanner && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm flex gap-2">
              <AlertTriangle className="shrink-0 text-amber-600 mt-0.5" size={18} />
              <div>
                <strong>Illustrative / manual mode.</strong> PAYE/NI is not HMRC-certified. RTI
                submit will return <code>not_configured</code> until{' '}
                <code>generic_http</code> + env credentials (or stored key) are set.
              </div>
            </div>
          )}

          {loading ? (
            <p className="text-muted-foreground text-sm">Loading…</p>
          ) : (
            <RichDataTable columns={columns} data={items} searchPlaceholder="Search runs…" />
          )}

          {selected && (
            <section className="glass-panel rounded-2xl border border-border/50 overflow-hidden">
              <div className="px-5 py-4 border-b border-border/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{selected.payrollNumber}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(selected.periodStart)} – {formatDate(selected.periodEnd)} ·{' '}
                    {selected.status}
                    {selected.rtiLastStatus ? ` · RTI ${selected.rtiLastStatus}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="text-xs text-muted-foreground"
                  onClick={() => setSelected(null)}
                >
                  Close
                </button>
              </div>

              <div className="px-5 py-4 flex flex-wrap gap-2 border-b border-border/30">
                <ActionBtn
                  busy={busy}
                  id="prepare"
                  icon={<RefreshCw size={14} />}
                  label="Prepare"
                  disabled={Boolean(selected.reversedAt)}
                  onClick={() =>
                    void runAction('Prepared', async () => {
                      const res = await preparePayrollRun(selected.id);
                      setExceptions(res.data?.exceptions || []);
                      setLines(res.data?.lines || []);
                    })
                  }
                />
                <ActionBtn
                  busy={busy}
                  id="approve"
                  icon={<CheckCircle2 size={14} />}
                  label="Approve"
                  disabled={Boolean(selected.reversedAt) || selected.status === 'approved'}
                  onClick={() =>
                    void runAction('Approved', async () => {
                      await approvePayrollRun(selected.id);
                    })
                  }
                />
                <ActionBtn
                  busy={busy}
                  id="fps"
                  icon={<Send size={14} />}
                  label="Submit FPS"
                  disabled={Boolean(selected.reversedAt)}
                  onClick={() =>
                    void runAction('FPS submitted (honest status)', async () => {
                      const res = await submitPayrollRti(selected.id, { type: 'FPS' });
                      toast.message(`FPS status: ${res.data?.honestStatus || res.data?.submission?.status}`);
                    })
                  }
                />
                <ActionBtn
                  busy={busy}
                  id="eps"
                  icon={<Send size={14} />}
                  label="Submit EPS"
                  disabled={Boolean(selected.reversedAt)}
                  onClick={() =>
                    void runAction('EPS submitted (honest status)', async () => {
                      const res = await submitPayrollRti(selected.id, { type: 'EPS' });
                      toast.message(`EPS status: ${res.data?.honestStatus || res.data?.submission?.status}`);
                    })
                  }
                />
                <ActionBtn
                  busy={busy}
                  id="payfile"
                  icon={<FileDown size={14} />}
                  label="Payment file"
                  disabled={Boolean(selected.reversedAt)}
                  onClick={() =>
                    void runAction('Payment file generated', async () => {
                      const res = await generatePayrollPaymentFile(selected.id, { format: 'csv' });
                      const url = res.data?.downloadUrl || res.data?.batch?.fileUrl;
                      if (url) window.open(url, '_blank');
                    })
                  }
                />
                <ActionBtn
                  busy={busy}
                  id="finance"
                  icon={<Landmark size={14} />}
                  label="Post finance"
                  disabled={Boolean(selected.reversedAt)}
                  onClick={() =>
                    void runAction('Posted to finance', async () => {
                      await postPayrollFinance(selected.id);
                      const pr = await rebuildPayrollPaymentReconciliation(selected.id);
                      setPaymentRecon(pr.data?.reconciliation || pr.data);
                    })
                  }
                />
                <ActionBtn
                  busy={busy}
                  id="reverse"
                  icon={<Undo2 size={14} />}
                  label="Reverse / adjust"
                  disabled={Boolean(selected.reversedAt)}
                  onClick={() => setReverseOpen(true)}
                />
              </div>

              {exceptions.length > 0 && (
                <div className="px-5 py-3 bg-rose-500/5 border-b border-border/30">
                  <div className="text-sm font-medium flex items-center gap-2 text-rose-700">
                    <ShieldAlert size={16} /> Exceptions ({exceptions.length})
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {exceptions.map((ex, i) => (
                      <li key={i}>
                        {ex.name || ex.employeeNumber || ex.employeeId}: {ex.reason || ex.code}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid lg:grid-cols-2 gap-0 divide-y lg:divide-y-0 lg:divide-x divide-border/30">
                <div className="p-5">
                  <h3 className="text-sm font-semibold mb-3">Lines ({lines.length})</h3>
                  {lines.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No lines — run Prepare.</p>
                  ) : (
                    <div className="overflow-x-auto max-h-72">
                      <table className="w-full text-sm">
                        <thead className="text-[11px] uppercase text-muted-foreground">
                          <tr>
                            <th className="text-left py-1">Employee</th>
                            <th className="text-right py-1">Gross</th>
                            <th className="text-right py-1">Net</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lines.map((l) => (
                            <tr key={l.id} className="border-t border-border/20">
                              <td className="py-2">{employeeName(l.employee)}</td>
                              <td className="py-2 text-right">{formatMoney(l.grossPay)}</td>
                              <td className="py-2 text-right font-medium text-[#D4A017]">
                                {formatMoney(
                                  l.netPay ??
                                    Number(l.grossPay) -
                                      Number(l.taxDeduction || 0) -
                                      Number(l.nationalInsurance || 0) -
                                      Number(l.pensionDeduction || 0)
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {hoursRecon && (
                    <p className="text-[11px] text-muted-foreground mt-3">
                      Hours×rate recon: {hoursRecon.readyCount ?? hoursRecon.summary?.readyCount ?? '—'} ready
                      · exceptions noted in Phase 1 preview
                    </p>
                  )}
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold mb-2">RTI submission history</h3>
                    {submissions.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No submissions yet.</p>
                    ) : (
                      <ul className="space-y-2 text-sm">
                        {submissions.map((s) => (
                          <li
                            key={s.id}
                            className="rounded-lg border border-border/40 px-3 py-2"
                          >
                            <div className="flex justify-between gap-2">
                              <span className="font-medium">
                                {s.submissionType} · {s.status}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {s.submittedAt ? formatDate(s.submittedAt) : '—'}
                              </span>
                            </div>
                            {s.errorMessage && (
                              <p className="text-xs text-rose-600 mt-1">{s.errorMessage}</p>
                            )}
                            {s.providerRef && (
                              <p className="text-xs text-muted-foreground">Ref: {s.providerRef}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold mb-2">Payment reconciliation</h3>
                    {paymentRecon ? (
                      <dl className="text-xs grid grid-cols-2 gap-1 text-muted-foreground">
                        <dt>Status</dt>
                        <dd>{paymentRecon.status}</dd>
                        <dt>Payslip net</dt>
                        <dd>{formatMoney(paymentRecon.totalPayslipNet)}</dd>
                        <dt>Payment net</dt>
                        <dd>{formatMoney(paymentRecon.totalPaymentNet)}</dd>
                        <dt>Variance</dt>
                        <dd>{formatMoney(paymentRecon.variance)}</dd>
                      </dl>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Not built yet — generate payment file / post finance.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      <HrModal open={showCreate} onClose={() => setShowCreate(false)} title="New payroll run" icon={Plus}>
        <form onSubmit={onCreate} className="space-y-4">
          <HrField label="Payroll number">
            <input
              className={hrInputClass}
              required
              value={form.payrollNumber}
              onChange={(e) => setForm({ ...form, payrollNumber: e.target.value })}
              placeholder="PR-2026-03"
            />
          </HrField>
          {bus.length > 0 && (
            <HrField label="Business unit">
              <select
                className={hrInputClass}
                value={form.businessUnitId}
                onChange={(e) => setForm({ ...form, businessUnitId: e.target.value })}
              >
                <option value="">All</option>
                {bus.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </HrField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Period start">
              <input
                type="date"
                className={hrInputClass}
                required
                value={form.periodStart}
                onChange={(e) => setForm({ ...form, periodStart: e.target.value })}
              />
            </HrField>
            <HrField label="Period end">
              <input
                type="date"
                className={hrInputClass}
                required
                value={form.periodEnd}
                onChange={(e) => setForm({ ...form, periodEnd: e.target.value })}
              />
            </HrField>
          </div>
          <HrField label="Payment date">
            <input
              type="date"
              className={hrInputClass}
              required
              value={form.paymentDate}
              onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
            />
          </HrField>
          <HrModalActions
            onCancel={() => setShowCreate(false)}
            submitLabel="Create"
            submitting={busy === 'create'}
          />
        </form>
      </HrModal>

      <HrModal open={reverseOpen} onClose={() => setReverseOpen(false)} title="Reverse / adjust" icon={Undo2}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAction('Reversed', async () => {
              await reversePayrollRun(selected!.id, {
                reason: reverseReason,
                createAdjustmentDraft: true,
              });
              setReverseOpen(false);
              setReverseReason('');
            });
          }}
          className="space-y-4"
        >
          <p className="text-sm text-muted-foreground">
            Posted figures are not silently recalculated. Provide an audit reason; an adjustment draft
            run will be created.
          </p>
          <HrField label="Reason">
            <textarea
              className={hrTextareaClass}
              required
              minLength={5}
              rows={3}
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
            />
          </HrField>
          <HrModalActions
            onCancel={() => setReverseOpen(false)}
            submitLabel="Reverse"
            submitting={busy === 'reverse'}
          />
        </form>
      </HrModal>
    </div>
  );
}

function ActionBtn(props: {
  busy: string | null;
  id: string;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={props.disabled || Boolean(props.busy)}
      onClick={props.onClick}
      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-muted hover:bg-muted/80 text-xs font-medium disabled:opacity-50"
    >
      {props.icon}
      {props.busy === props.id ? '…' : props.label}
    </button>
  );
}
