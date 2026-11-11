'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  listPayRateVersions, createPayRateVersion, listEmployeeProfileHistory,
  listRtwChecks, createRtwCheck, listEmploymentContracts,
  sendEmploymentContract, supersedeEmploymentContract,
  listTimesheetLines, approveTimesheetLine, rejectTimesheetLine,
  listPensions, listHrMessageThreads, listOffboardingChecklists,
  startEmployeeOffboarding, updateOffboardingChecklist,
  getEmployeeSponsorPanel, listUsers,
  type HrPayBasis, type HrRtwCheckMethod, type HrRtwCheckOutcome,
} from '@/lib/api';
import {
  formatDate, formatDateTime, formatMoney, hrApiError, isApiMissing,
  PAY_BASIS_OPTIONS, RTW_CHECK_METHODS, RTW_CHECK_OUTCOMES, statusBadgeClass,
} from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { Check, FileSignature, Plus, Send, X } from 'lucide-react';

const GOLD_BTN =
  'inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium shadow-lg shadow-[#D4A017]/20 disabled:opacity-50';

export type Phase1Tab =
  | 'contracts'
  | 'pay'
  | 'time'
  | 'rtw_checks'
  | 'pension'
  | 'sponsor'
  | 'messages'
  | 'history'
  | 'offboarding';

type Props = {
  employeeId: string;
  tab: Phase1Tab;
  canWrite: boolean;
  sessionUserId?: string;
  /** Preloaded payload from /360 when available */
  bundle?: {
    payRates?: any[];
    rtwChecks?: any[];
    contracts?: any[];
    timesheets?: any[];
    pension?: any;
    messages?: any[];
    profileHistory?: any[];
    profileHistoryCount?: number;
    offboarding?: any[];
  } | null;
  onChanged?: () => void;
};

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-sm text-muted-foreground py-8 text-center">{children}</div>;
}

export function Employee360Phase1Panel({ employeeId, tab, canWrite, sessionUserId, bundle, onChanged }: Props) {
  const [loading, setLoading] = useState(true);
  const [apiNote, setApiNote] = useState<string | null>(null);
  const [payRates, setPayRates] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [rtwChecks, setRtwChecks] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [timesheets, setTimesheets] = useState<any[]>([]);
  const [pension, setPension] = useState<any>(null);
  const [sponsor, setSponsor] = useState<{ assignment: any; events: any[] } | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [offboarding, setOffboarding] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const [payOpen, setPayOpen] = useState(false);
  const [rtwOpen, setRtwOpen] = useState(false);
  const [offOpen, setOffOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    payBasis: 'hourly' as HrPayBasis,
    contractualHoursPerWeek: '',
    effectiveFrom: '',
    reason: '',
  });
  const [hrUsers, setHrUsers] = useState<any[]>([]);
  const [rtwForm, setRtwForm] = useState({
    checkMethod: 'online_share_code' as HrRtwCheckMethod,
    outcome: 'pending' as HrRtwCheckOutcome,
    checkedAt: new Date().toISOString().slice(0, 10),
    reviewerUserId: '',
    homeOfficeReference: '',
    conditions: '',
    recheckDueDate: '',
    notes: '',
  });

  function userLabel(u?: { id?: string | number; firstName?: string; lastName?: string; email?: string; name?: string } | null) {
    if (!u) return '';
    if (u.name) return u.name;
    const full = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
    return full || u.email || '';
  }

  function resolveReviewerLabel(c: any): string {
    if (c?.reviewerName) return String(c.reviewerName);
    if (c?.reviewer?.name) return String(c.reviewer.name);
    if (c?.reviewer?.email) return String(c.reviewer.email);
    const id = c?.reviewerUserId || c?.reviewer?.id;
    if (id != null) {
      const match = hrUsers.find((u) => String(u.id) === String(id));
      const label = userLabel(match);
      if (label) return label;
    }
    return '—';
  }
  const [offForm, setOffForm] = useState({
    finalWorkingDay: '',
    employmentEndDate: '',
    finalPayDate: '',
    notes: '',
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setApiNote(null);
      try {
        if (tab === 'rtw_checks' && hrUsers.length === 0) {
          try {
            const res: any = await listUsers();
            const users = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
            const hrRole = /HR_|ADMIN|SUPER_ADMIN/i;
            const filtered = users.filter((u: any) => {
              const roles = (u.roles || u.roleNames || []).map((r: any) => String(r?.name || r || ''));
              return roles.length === 0 || roles.some((r: string) => hrRole.test(r));
            });
            if (!cancelled) setHrUsers(filtered.length ? filtered : users);
          } catch {
            /* optional fallback for name resolution */
          }
        }
        if (tab === 'pay') {
          if (bundle?.payRates) {
            if (!cancelled) setPayRates(bundle.payRates);
          } else {
            try {
              const res = await listPayRateVersions({ employeeId, limit: 100 });
              if (!cancelled) setPayRates(res.data || []);
            } catch (err) {
              if (isApiMissing(err)) setApiNote('Pay rates API not live yet (GET /api/hr/pay-rates)');
              else toast.error(hrApiError(err, 'Failed to load pay rates'));
              if (!cancelled) setPayRates([]);
            }
          }
        }
        if (tab === 'history') {
          if (bundle?.profileHistory) {
            if (!cancelled) setHistory(bundle.profileHistory);
          } else {
            try {
              const res = await listEmployeeProfileHistory(employeeId, { limit: 200 });
              if (!cancelled) setHistory(res.data || []);
            } catch (err) {
              if (isApiMissing(err)) setApiNote('Profile history API not live yet');
              else toast.error(hrApiError(err, 'Failed to load history'));
              if (!cancelled) setHistory([]);
            }
          }
        }
        if (tab === 'rtw_checks') {
          if (bundle?.rtwChecks) {
            if (!cancelled) setRtwChecks(bundle.rtwChecks);
          } else {
            try {
              const res = await listRtwChecks({ employeeId, limit: 100 });
              if (!cancelled) setRtwChecks(res.data || []);
            } catch (err) {
              if (isApiMissing(err)) setApiNote('Formal RTW checks API not live yet');
              else toast.error(hrApiError(err, 'Failed to load RTW checks'));
              if (!cancelled) setRtwChecks([]);
            }
          }
        }
        if (tab === 'contracts') {
          if (bundle?.contracts) {
            if (!cancelled) setContracts(bundle.contracts);
          } else {
            try {
              const res = await listEmploymentContracts({ employeeId, limit: 100 });
              if (!cancelled) setContracts(res.data || []);
            } catch (err) {
              toast.error(hrApiError(err, 'Failed to load contracts'));
              if (!cancelled) setContracts([]);
            }
          }
        }
        if (tab === 'time') {
          if (bundle?.timesheets) {
            if (!cancelled) setTimesheets(bundle.timesheets);
          } else {
            try {
              const res = await listTimesheetLines({ employeeId, approvalStatus: 'pending', limit: 100 });
              if (!cancelled) setTimesheets(res.data || []);
            } catch (err) {
              if (isApiMissing(err)) setApiNote('Timesheet approval API not live yet');
              else toast.error(hrApiError(err, 'Failed to load timesheets'));
              if (!cancelled) setTimesheets([]);
            }
          }
        }
        if (tab === 'sponsor') {
          try {
            const res = await getEmployeeSponsorPanel(employeeId);
            if (!cancelled) setSponsor(res.data || { assignment: null, events: [] });
          } catch (err) {
            if (isApiMissing(err)) setApiNote('Sponsor API not live yet (migration 028)');
            else toast.error(hrApiError(err, 'Failed to load sponsor panel'));
            if (!cancelled) setSponsor({ assignment: null, events: [] });
          }
        }
        if (tab === 'pension') {
          if (bundle?.pension) {
            if (!cancelled) setPension(Array.isArray(bundle.pension) ? bundle.pension[0] : bundle.pension);
          } else {
            try {
              const res = await listPensions({ employeeId, limit: 20 });
              if (!cancelled) setPension((res.data || [])[0] || null);
            } catch {
              if (!cancelled) setPension(null);
            }
          }
        }
        if (tab === 'messages') {
          if (bundle?.messages) {
            if (!cancelled) setMessages(bundle.messages);
          } else {
            try {
              const res = await listHrMessageThreads({ employeeId, limit: 50 });
              if (!cancelled) setMessages(res.data || []);
            } catch (err) {
              if (isApiMissing(err)) setApiNote('Messages API not live yet');
              else if (!cancelled) setMessages([]);
            }
          }
        }
        if (tab === 'offboarding') {
          if (bundle?.offboarding) {
            if (!cancelled) setOffboarding(bundle.offboarding);
          } else {
            try {
              const res = await listOffboardingChecklists({ employeeId, limit: 100 });
              if (!cancelled) setOffboarding(res.data || []);
            } catch (err) {
              if (isApiMissing(err)) setApiNote('Offboarding API not live yet');
              else if (!cancelled) setOffboarding([]);
            }
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [employeeId, tab, bundle]);

  async function savePay(e: React.FormEvent) {
    e.preventDefault();
    if (!payForm.amount || !payForm.effectiveFrom) {
      toast.error('Amount and effective from are required');
      return;
    }
    setSaving(true);
    try {
      await createPayRateVersion({
        employeeId,
        amount: Number(payForm.amount),
        payBasis: payForm.payBasis,
        contractualHoursPerWeek: payForm.contractualHoursPerWeek ? Number(payForm.contractualHoursPerWeek) : null,
        effectiveFrom: payForm.effectiveFrom,
        reason: payForm.reason || null,
        setCurrent: true,
      });
      toast.success('Pay amendment created');
      setPayOpen(false);
      setPayForm({ amount: '', payBasis: 'hourly', contractualHoursPerWeek: '', effectiveFrom: '', reason: '' });
      onChanged?.();
      const res = await listPayRateVersions({ employeeId, limit: 100 }).catch(() => null);
      if (res) setPayRates(res.data || []);
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Pay rates API not live yet' : hrApiError(err, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  async function saveRtw(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await createRtwCheck({
        employeeId,
        checkMethod: rtwForm.checkMethod,
        outcome: rtwForm.outcome,
        checkedAt: rtwForm.checkedAt || undefined,
        reviewerUserId: rtwForm.reviewerUserId || sessionUserId,
        homeOfficeReference: rtwForm.homeOfficeReference || null,
        conditions: rtwForm.conditions || null,
        recheckDueDate: rtwForm.recheckDueDate || null,
        notes: rtwForm.notes || null,
      });
      toast.success('Formal RTW check recorded');
      setRtwOpen(false);
      onChanged?.();
      const res = await listRtwChecks({ employeeId, limit: 100 }).catch(() => null);
      if (res) setRtwChecks(res.data || []);
    } catch (err) {
      toast.error(isApiMissing(err) ? 'RTW checks API not live yet' : hrApiError(err, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onSendContract(id: string) {
    try {
      await sendEmploymentContract(id);
      toast.success('Contract sent for signature');
      onChanged?.();
      const res = await listEmploymentContracts({ employeeId, limit: 100 });
      setContracts(res.data || []);
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Send endpoint not live yet' : hrApiError(err, 'Send failed'));
    }
  }

  async function onSupersede(id: string) {
    if (!window.confirm('Mark this contract as superseded and prepare a new version?')) return;
    try {
      await supersedeEmploymentContract(id);
      toast.success('Contract superseded');
      onChanged?.();
      const res = await listEmploymentContracts({ employeeId, limit: 100 });
      setContracts(res.data || []);
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Supersede endpoint not live yet' : hrApiError(err, 'Failed'));
    }
  }

  async function onApproveTime(id: string) {
    try {
      await approveTimesheetLine(id);
      toast.success('Payable hours approved');
      setTimesheets((rows) => rows.filter((r) => r.id !== id));
      onChanged?.();
    } catch (err) {
      toast.error(hrApiError(err, 'Approve failed'));
    }
  }

  async function onRejectTime(id: string) {
    const rejectionReason = window.prompt('Rejection reason') || undefined;
    try {
      await rejectTimesheetLine(id, { rejectionReason });
      toast.success('Rejected');
      setTimesheets((rows) => rows.filter((r) => r.id !== id));
      onChanged?.();
    } catch (err) {
      toast.error(hrApiError(err, 'Reject failed'));
    }
  }

  async function startOffboard(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await startEmployeeOffboarding(employeeId, {
        finalWorkingDay: offForm.finalWorkingDay || undefined,
        employmentEndDate: offForm.employmentEndDate || undefined,
        finalPayDate: offForm.finalPayDate || undefined,
        notes: offForm.notes || undefined,
      });
      const items = Array.isArray(res.data) ? res.data : [res.data].filter(Boolean);
      setOffboarding(items.length ? items : await listOffboardingChecklists({ employeeId }).then((r) => r.data || []).catch(() => []));
      toast.success('Offboarding checklist started');
      setOffOpen(false);
      onChanged?.();
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Offboarding API not live yet' : hrApiError(err, 'Failed to start'));
    } finally {
      setSaving(false);
    }
  }

  async function toggleOffItem(item: any) {
    try {
      await updateOffboardingChecklist(item.id, { isDone: !item.isDone });
      setOffboarding((rows) => rows.map((r) => (r.id === item.id ? { ...r, isDone: !r.isDone } : r)));
      onChanged?.();
    } catch (err) {
      toast.error(hrApiError(err, 'Update failed'));
    }
  }

  if (loading) return <div className="text-sm text-muted-foreground py-6">Loading…</div>;

  return (
    <div className="space-y-4">
      {apiNote && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700">{apiNote}</div>
      )}

      {tab === 'pay' && (
        <>
          <div className="flex justify-between items-center gap-2">
            <p className="text-xs text-muted-foreground">Enter rates manually per employee — no default wage is applied.</p>
            {canWrite && (
              <button type="button" className={GOLD_BTN} onClick={() => setPayOpen(true)}>
                <Plus size={14} /> New amendment
              </button>
            )}
          </div>
          {payRates.length === 0 ? <Empty>No pay rate versions yet.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {payRates.map((r) => (
                <div key={r.id} className="px-4 py-3 flex flex-wrap justify-between gap-2 text-sm bg-card/40">
                  <div>
                    <div className="font-semibold">{formatMoney(r.amount, r.currency || 'GBP')} <span className="text-muted-foreground font-normal">/ {r.payBasis}</span></div>
                    <div className="text-xs text-muted-foreground">
                      Effective {formatDate(r.effectiveFrom)}{r.effectiveTo ? ` → ${formatDate(r.effectiveTo)}` : ' (current open)'}
                      {r.contractualHoursPerWeek != null ? ` · ${r.contractualHoursPerWeek}h/wk` : ''}
                    </div>
                    {r.reason ? <div className="text-xs mt-1">{r.reason}</div> : null}
                  </div>
                  {r.previousAmount != null && (
                    <div className="text-xs text-muted-foreground self-center">Prev {formatMoney(r.previousAmount, r.currency || 'GBP')}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'history' && (
        <>
          <p className="text-xs text-muted-foreground">Employer-only profile field change history. Employees do not see previous address versions in self-service.</p>
          {history.length === 0 ? <Empty>No profile changes recorded.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {history.map((h) => (
                <div key={h.id || `${h.fieldName}-${h.changedAt}`} className="px-4 py-3 text-sm">
                  <div className="font-medium capitalize">{String(h.fieldName || h.field_name || '').replace(/_/g, ' ')}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {formatDateTime(h.changedAt || h.changed_at)} · {h.source || 'hr_admin'}
                  </div>
                  <div className="mt-1 text-xs">
                    <span className="text-muted-foreground line-through mr-2">{h.oldValue ?? h.old_value ?? '—'}</span>
                    <span className="font-medium">{h.newValue ?? h.new_value ?? '—'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'rtw_checks' && (
        <>
          <div className="flex justify-between items-center gap-2">
            <p className="text-xs text-muted-foreground">Document upload alone is not a completed check — capture method, outcome, reviewer, and recheck date.</p>
            {canWrite && (
              <button
                type="button"
                className={GOLD_BTN}
                onClick={() => {
                  setRtwForm((prev) => ({
                    ...prev,
                    reviewerUserId: sessionUserId ? String(sessionUserId) : prev.reviewerUserId,
                  }));
                  setRtwOpen(true);
                  void listUsers()
                    .then((res: any) => {
                      const users = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
                      const hrRole = /HR_|ADMIN|SUPER_ADMIN/i;
                      const filtered = users.filter((u: any) => {
                        const roles = (u.roles || u.roleNames || []).map((r: any) => String(r?.name || r || ''));
                        return roles.length === 0 || roles.some((r: string) => hrRole.test(r));
                      });
                      setHrUsers(filtered.length ? filtered : users);
                    })
                    .catch(() => setHrUsers([]));
                }}
              >
                <Plus size={14} /> Formal RTW check
              </button>
            )}
          </div>
          {rtwChecks.length === 0 ? <Empty>No formal RTW checks yet.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {rtwChecks.map((c) => (
                <div key={c.id} className="px-4 py-3 text-sm flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-medium capitalize">{String(c.checkMethod || '').replace(/_/g, ' ')}</div>
                    <div className="text-xs text-muted-foreground">
                      Checked {formatDate(c.checkedAt)} · Reviewer {resolveReviewerLabel(c)} · Recheck due {formatDate(c.recheckDueDate)}
                      {c.homeOfficeReference ? ` · Ref ${c.homeOfficeReference}` : ''}
                    </div>
                    {(c.conditionsRestrictions || c.conditions || c.restrictions) && (
                      <div className="text-xs mt-1">{c.conditionsRestrictions || c.conditions || c.restrictions}</div>
                    )}
                  </div>
                  <span className={`self-start text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(c.outcome)}`}>
                    {c.outcome}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'contracts' && (
        <>
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted-foreground">Signature status and send / supersede actions.</p>
            <Link href="/hr/employment-contracts" className="text-xs text-[#D4A017] hover:underline">All contracts</Link>
          </div>
          {contracts.length === 0 ? <Empty>No contracts on file.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {contracts.map((c) => (
                <div key={c.id} className="px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{c.jobTitle || 'Contract'}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(c.startDate)} · Signed {formatDate(c.signedAt || c.signed_at)}
                      {c.sentAt || c.sent_at ? ` · Sent ${formatDate(c.sentAt || c.sent_at)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(c.status)}`}>
                      {String(c.status || '').replace(/_/g, ' ')}
                    </span>
                    {canWrite && ['draft', 'pending_approval', 'declined'].includes(String(c.status)) && (
                      <button type="button" className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border text-xs font-medium" onClick={() => void onSendContract(c.id)}>
                        <Send size={12} /> Send
                      </button>
                    )}
                    {canWrite && !['superseded', 'terminated', 'expired'].includes(String(c.status)) && (
                      <button type="button" className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border text-xs font-medium" onClick={() => void onSupersede(c.id)}>
                        <FileSignature size={12} /> Supersede
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'time' && (
        <>
          <p className="text-xs text-muted-foreground">
            Pending payable hours. Actual (raw) hours may differ from payable hours after unpaid breaks.
          </p>
          {timesheets.length === 0 ? <Empty>No pending payable timesheet lines.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {timesheets.map((t) => (
                <div key={t.id} className="px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{formatDate(t.workDate)}</div>
                    <div className="text-xs text-muted-foreground">
                      Actual {t.rawHours ?? '—'}h · unpaid break {t.breakMinutesUnpaid ?? 0}m · <strong>payable {t.payableHours ?? '—'}h</strong>
                    </div>
                  </div>
                  {canWrite && (
                    <div className="flex gap-1">
                      <button type="button" className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10" title="Approve payable hours" onClick={() => void onApproveTime(t.id)}>
                        <Check size={16} />
                      </button>
                      <button type="button" className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10" title="Reject" onClick={() => void onRejectTime(t.id)}>
                        <X size={16} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'pension' && (
        pension ? (
          <div className="glass-panel rounded-xl border border-border/40 p-4 text-sm space-y-1">
            <div className="font-semibold">{pension.schemeName || 'Workplace pension'}</div>
            <div className="text-xs text-muted-foreground">
              {pension.enrolled ? 'Enrolled' : pension.eligible ? 'Eligible' : 'Not eligible'}
              {pension.contributionPct != null ? ` · Employee ${pension.contributionPct}%` : ''}
              {pension.employerContributionPct != null ? ` · Employer ${pension.employerContributionPct}%` : ''}
            </div>
            {pension.assessmentOutcome && (
              <div className="text-xs text-muted-foreground">
                Assessment: {pension.assessmentOutcome}
                {pension.assessmentEffectiveFrom ? ` from ${formatDate(pension.assessmentEffectiveFrom)}` : ''}
              </div>
            )}
            {pension.optOutDate && (
              <div className="text-xs text-muted-foreground">
                Opt-out {formatDate(pension.optOutDate)}
                {pension.nextReEnrolmentDue ? ` · re-enrol due ${formatDate(pension.nextReEnrolmentDue)}` : ''}
              </div>
            )}
            <Link href="/hr/pension" className="text-xs text-[#D4A017] hover:underline inline-block mt-2">Open pension module</Link>
          </div>
        ) : (
          <Empty>No pension record for this employee.</Empty>
        )
      )}

      {tab === 'sponsor' && (
        <div className="space-y-3">
          <div className="text-xs text-amber-700/90 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
            Review queue only — ZAAM does not submit to Home Office SMS. Manage at{' '}
            <Link href="/hr/sponsor" className="underline text-[#D4A017]">Sponsor licence</Link>.
          </div>
          {sponsor?.assignment ? (
            <div className="glass-panel rounded-xl border border-border/40 p-4 text-sm space-y-1">
              <div className="font-semibold">{Number(sponsor.assignment.isSponsored) ? 'Sponsored worker' : 'Not currently sponsored'}</div>
              <div className="text-xs text-muted-foreground">
                CoS {sponsor.assignment.cosNumber || '—'} · SOC {sponsor.assignment.socCode || '—'} · expires {formatDate(sponsor.assignment.cosExpiryDate) || '—'}
              </div>
              <div className="text-xs text-muted-foreground">
                Location on CoS: {sponsor.assignment.workLocationOnCos || '—'}
              </div>
            </div>
          ) : (
            <Empty>No sponsor assignment on file.</Empty>
          )}
          {(sponsor?.events || []).length > 0 && (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {sponsor!.events.slice(0, 8).map((ev) => (
                <div key={ev.id} className="px-4 py-3 text-sm flex justify-between gap-3">
                  <div>
                    <div className="font-medium capitalize">{String(ev.eventType || '').replace(/_/g, ' ')}</div>
                    <div className="text-xs text-muted-foreground">{formatDateTime(ev.detectedAt)} · due {formatDate(ev.dueBy) || '—'}</div>
                  </div>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full h-fit ${statusBadgeClass(ev.status)}`}>{ev.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'messages' && (
        <>
          <div className="flex justify-between">
            <p className="text-xs text-muted-foreground">Threads linked to this employee.</p>
            <Link href="/hr/messages" className="text-xs text-[#D4A017] hover:underline">Inbox</Link>
          </div>
          {messages.length === 0 ? <Empty>No message threads.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {messages.map((m) => (
                <div key={m.id} className="px-4 py-3 text-sm">
                  <div className="font-medium">{m.subject || 'Thread'}</div>
                  <div className="text-xs text-muted-foreground">{formatDateTime(m.lastMessageAt || m.createdAt)} · {m.lastBody || '—'}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'offboarding' && (
        <>
          <div className="flex justify-between items-center gap-2">
            <p className="text-xs text-muted-foreground">Start checklist and mark items complete. Final working day, employment end, and final pay dates are separate.</p>
            {canWrite && (
              <button type="button" className={GOLD_BTN} onClick={() => setOffOpen(true)}>
                <Plus size={14} /> Start offboarding
              </button>
            )}
          </div>
          {offboarding.length === 0 ? <Empty>No offboarding checklist yet.</Empty> : (
            <div className="divide-y divide-border/40 rounded-xl border border-border/40 overflow-hidden">
              {offboarding.map((item) => (
                <label key={item.id} className="px-4 py-3 text-sm flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={!!item.isDone}
                    disabled={!canWrite}
                    onChange={() => void toggleOffItem(item)}
                  />
                  <div>
                    <div className={item.isDone ? 'line-through text-muted-foreground' : 'font-medium'}>{item.itemLabel || item.itemKey}</div>
                    {(item.finalWorkingDay || item.employmentEndDate || item.finalPayDate) && (
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Final day {formatDate(item.finalWorkingDay)} · End {formatDate(item.employmentEndDate)} · Final pay {formatDate(item.finalPayDate)}
                      </div>
                    )}
                    {item.notes ? <div className="text-xs text-muted-foreground mt-0.5">{item.notes}</div> : null}
                  </div>
                </label>
              ))}
            </div>
          )}
        </>
      )}

      <HrModal open={payOpen} onClose={() => setPayOpen(false)} title="Pay & hours amendment" icon={Plus}>
        <form onSubmit={savePay} className="space-y-4">
          <HrField label="Amount (manual — no default)">
            <input type="number" step="0.01" required className={hrInputClass} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
          </HrField>
          <HrField label="Basis">
            <select className={hrInputClass} value={payForm.payBasis} onChange={(e) => setPayForm({ ...payForm, payBasis: e.target.value as HrPayBasis })}>
              {PAY_BASIS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </HrField>
          <HrField label="Contractual hours / week">
            <input type="number" step="0.25" className={hrInputClass} value={payForm.contractualHoursPerWeek} onChange={(e) => setPayForm({ ...payForm, contractualHoursPerWeek: e.target.value })} />
          </HrField>
          <HrField label="Effective from">
            <input type="date" required className={hrInputClass} value={payForm.effectiveFrom} onChange={(e) => setPayForm({ ...payForm, effectiveFrom: e.target.value })} />
          </HrField>
          <HrField label="Reason">
            <textarea className={hrTextareaClass} value={payForm.reason} onChange={(e) => setPayForm({ ...payForm, reason: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setPayOpen(false)} submitLabel="Create amendment" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={rtwOpen} onClose={() => setRtwOpen(false)} title="Formal RTW check" icon={Plus}>
        <form onSubmit={saveRtw} className="space-y-4">
          <HrField label="Check method">
            <select className={hrInputClass} value={rtwForm.checkMethod} onChange={(e) => setRtwForm({ ...rtwForm, checkMethod: e.target.value as HrRtwCheckMethod })}>
              {RTW_CHECK_METHODS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </HrField>
          <HrField label="Outcome">
            <select className={hrInputClass} value={rtwForm.outcome} onChange={(e) => setRtwForm({ ...rtwForm, outcome: e.target.value as HrRtwCheckOutcome })}>
              {RTW_CHECK_OUTCOMES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </HrField>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Checked date">
              <input type="date" className={hrInputClass} value={rtwForm.checkedAt} onChange={(e) => setRtwForm({ ...rtwForm, checkedAt: e.target.value })} />
            </HrField>
            <HrField label="Recheck due">
              <input type="date" className={hrInputClass} value={rtwForm.recheckDueDate} onChange={(e) => setRtwForm({ ...rtwForm, recheckDueDate: e.target.value })} />
            </HrField>
          </div>
          <HrField label="Home Office / share-code reference">
            <input className={hrInputClass} value={rtwForm.homeOfficeReference} onChange={(e) => setRtwForm({ ...rtwForm, homeOfficeReference: e.target.value })} />
          </HrField>
          <HrField label="Conditions / restrictions">
            <textarea className={hrTextareaClass} value={rtwForm.conditions} onChange={(e) => setRtwForm({ ...rtwForm, conditions: e.target.value })} />
          </HrField>
          <HrField label="Reviewer">
            <select
              className={hrInputClass}
              required
              value={rtwForm.reviewerUserId || (sessionUserId ? String(sessionUserId) : '')}
              onChange={(e) => setRtwForm({ ...rtwForm, reviewerUserId: e.target.value })}
            >
              {!hrUsers.some((u) => String(u.id) === String(sessionUserId)) && sessionUserId && (
                <option value={String(sessionUserId)}>Current user</option>
              )}
              {hrUsers.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {userLabel(u) || u.email || `User ${u.id}`}
                </option>
              ))}
            </select>
          </HrField>
          <HrField label="Notes">
            <textarea className={hrTextareaClass} value={rtwForm.notes} onChange={(e) => setRtwForm({ ...rtwForm, notes: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setRtwOpen(false)} submitLabel="Save check" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={offOpen} onClose={() => setOffOpen(false)} title="Start offboarding" icon={Plus}>
        <form onSubmit={startOffboard} className="space-y-4">
          <HrField label="Final working day">
            <input type="date" className={hrInputClass} value={offForm.finalWorkingDay} onChange={(e) => setOffForm({ ...offForm, finalWorkingDay: e.target.value })} />
          </HrField>
          <HrField label="Employment end date">
            <input type="date" className={hrInputClass} value={offForm.employmentEndDate} onChange={(e) => setOffForm({ ...offForm, employmentEndDate: e.target.value })} />
          </HrField>
          <HrField label="Final pay date">
            <input type="date" className={hrInputClass} value={offForm.finalPayDate} onChange={(e) => setOffForm({ ...offForm, finalPayDate: e.target.value })} />
          </HrField>
          <HrField label="Notes">
            <textarea className={hrTextareaClass} value={offForm.notes} onChange={(e) => setOffForm({ ...offForm, notes: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setOffOpen(false)} submitLabel="Start checklist" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
