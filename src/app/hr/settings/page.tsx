'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import { getHrSettings, updateHrSettings, type HrOrgSettings } from '@/lib/api';
import { hrApiError, isApiMissing } from '@/lib/hr-utils';
import { hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import {
  APPROVER_ROLE_OPTIONS,
  approvalToApi,
  defaultHrSettingsForm,
  overtimeToApi,
  settingsFromApi,
  type ApproverRole,
  type HrSettingsFormState,
} from '@/lib/hr-settings-form';
import { toast } from 'sonner';
import { AlertTriangle, Plus, Save, Settings, X } from 'lucide-react';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PAY_FREQ = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'fortnightly', label: 'Fortnightly' },
  { value: 'four_weekly', label: 'Four-weekly' },
  { value: 'monthly', label: 'Monthly' },
];

function ReminderDayChips({
  days,
  onChange,
}: {
  days: number[];
  onChange: (next: number[]) => void;
}) {
  const [draft, setDraft] = useState('');

  function addDay() {
    const n = Number(draft.trim());
    if (!Number.isFinite(n) || n <= 0) {
      toast.error('Enter a positive number of days');
      return;
    }
    if (days.includes(n)) {
      setDraft('');
      return;
    }
    onChange([...days, n].sort((a, b) => b - a));
    setDraft('');
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {days.length === 0 && (
          <span className="text-xs text-muted-foreground">No reminder thresholds yet</span>
        )}
        {days.map((d) => (
          <span
            key={d}
            className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2.5 py-1 text-xs font-medium"
          >
            {d} days
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground"
              aria-label={`Remove ${d} day reminder`}
              onClick={() => onChange(days.filter((x) => x !== d))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="number"
          min={1}
          className={`${hrInputClass} max-w-[140px]`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. 90"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addDay();
            }
          }}
        />
        <button
          type="button"
          onClick={addDay}
          className="inline-flex items-center gap-1 h-10 px-3 rounded-xl border border-border/60 text-sm hover:bg-muted/40"
        >
          <Plus size={14} /> Add
        </button>
      </div>
      <span className="text-[11px] text-muted-foreground">Days before recheck / visa expiry (e.g. 90, 60, 30)</span>
    </div>
  );
}

function ApprovalSteps({
  label,
  steps,
  onChange,
}: {
  label: string;
  steps: ApproverRole[];
  onChange: (next: ApproverRole[]) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border/40 p-3">
      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</div>
      <div className="space-y-2">
        {steps.map((role, idx) => (
          <div key={`${label}-${idx}`} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground w-14 shrink-0">Step {idx + 1}</span>
            <select
              className={hrInputClass}
              value={role}
              onChange={(e) => {
                const next = [...steps];
                next[idx] = e.target.value as ApproverRole;
                onChange(next);
              }}
            >
              {APPROVER_ROLE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground p-1"
              aria-label="Remove step"
              disabled={steps.length <= 1}
              onClick={() => onChange(steps.filter((_, i) => i !== idx))}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="inline-flex items-center gap-1 text-xs text-[#D4A017] hover:underline"
        onClick={() => onChange([...steps, 'hr'])}
      >
        <Plus size={12} /> Add approval step
      </button>
    </div>
  );
}

export default function HrSettingsPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const [loading, setLoading] = useState(true);
  const [apiMissing, setApiMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<HrSettingsFormState>(defaultHrSettingsForm);

  const orgId = session?.user?.organizationId;

  const applySettings = useCallback((data: HrOrgSettings) => {
    setForm(settingsFromApi(data || {}));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getHrSettings({ organizationId: orgId });
      applySettings(res.data || {});
      setApiMissing(false);
    } catch (err) {
      if (isApiMissing(err)) {
        setApiMissing(true);
      } else {
        toast.error(hrApiError(err, 'Failed to load HR settings'));
      }
    } finally {
      setLoading(false);
    }
  }, [orgId, applySettings]);

  useEffect(() => {
    if (!hydrated || !hasAccess) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void load();
  }, [hydrated, hasAccess, session?.accessToken, router, load]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (form.rtwReminderDays.length === 0) {
      toast.error('Add at least one RTW reminder threshold');
      return;
    }
    if (form.overtime.enabled && (!form.overtime.multiplier || form.overtime.multiplier <= 0)) {
      toast.error('Overtime rate multiplier must be greater than 0');
      return;
    }

    setSaving(true);
    try {
      const res = await updateHrSettings({
        organizationId: orgId,
        defaultPayFrequency: form.defaultPayFrequency,
        holidayYearStartMonth: form.holidayYearStartMonth,
        unpaidBreakDefaultMinutes: form.unpaidBreakDefaultMinutes,
        rtwReminderDaysJson: form.rtwReminderDays,
        approvalHierarchyJson: approvalToApi(form.approval),
        overtimePolicyJson: overtimeToApi(form.overtime),
        biometricEnabled: form.biometricEnabled,
        biometricDpiaAcknowledged: form.biometricDpiaAcknowledged,
        gpsClockEnabled: form.gpsClockEnabled,
        gpsPurposeNotice: form.gpsPurposeNotice,
        gpsRetentionDays: form.gpsRetentionDays,
        defaultAttendanceMethod: form.defaultAttendanceMethod as HrOrgSettings['defaultAttendanceMethod'],
        autoDisciplineFromAttendance: false,
      });
      applySettings(res.data || {});
      setApiMissing(false);
      toast.success('HR settings saved');
    } catch (err) {
      toast.error(isApiMissing(err) ? 'HR settings API not available yet' : hrApiError(err, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  if (!hydrated || !hasAccess) {
    return (
      <div className="min-h-screen app-surface">
        <Sidebar />
        <div className="flex flex-col lg:ml-[280px]">
          <Header title="HR · Settings" />
          <main className="p-6 text-muted-foreground">{!hasAccess ? 'Access denied' : 'Loading…'}</main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Settings" />
        <main className="p-6 md:p-8 space-y-6 max-w-3xl">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#D4A017]/10 text-[#D4A017]">
              <Settings size={20} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Organisation HR config</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Defaults for pay frequency, holiday year, unpaid breaks, approvals, overtime, and RTW reminders. Employee wages are never hard-coded — rates are set per person.
              </p>
            </div>
          </div>

          {apiMissing && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-amber-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div className="text-sm">
                <div className="font-semibold">Settings API not deployed yet</div>
                <div className="text-xs mt-0.5 opacity-80">
                  You can still edit and retry once the HR settings API is live.
                </div>
              </div>
            </div>
          )}

          {loading ? (
            <div className="text-muted-foreground">Loading…</div>
          ) : (
            <form onSubmit={onSave} className="glass-panel rounded-2xl border border-border/50 p-5 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Default pay frequency</span>
                  <select
                    className={hrInputClass}
                    value={form.defaultPayFrequency}
                    onChange={(e) => setForm({ ...form, defaultPayFrequency: e.target.value })}
                  >
                    {PAY_FREQ.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Holiday year start month</span>
                  <select
                    className={hrInputClass}
                    value={form.holidayYearStartMonth}
                    onChange={(e) => setForm({ ...form, holidayYearStartMonth: Number(e.target.value) })}
                  >
                    {MONTHS.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Unpaid break default (minutes)</span>
                  <input
                    type="number"
                    min={0}
                    className={hrInputClass}
                    value={form.unpaidBreakDefaultMinutes}
                    onChange={(e) => setForm({ ...form, unpaidBreakDefaultMinutes: Number(e.target.value) })}
                  />
                </label>
                <div className="space-y-1.5 sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">RTW reminder day thresholds</span>
                  <ReminderDayChips
                    days={form.rtwReminderDays}
                    onChange={(rtwReminderDays) => setForm({ ...form, rtwReminderDays })}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Approval hierarchy</div>
                <p className="text-xs text-muted-foreground -mt-1">Ordered steps for who approves leave, time, and payroll.</p>
                <div className="grid gap-3">
                  <ApprovalSteps
                    label="Leave"
                    steps={form.approval.leave}
                    onChange={(leave) => setForm({ ...form, approval: { ...form.approval, leave } })}
                  />
                  <ApprovalSteps
                    label="Time / timesheets"
                    steps={form.approval.time}
                    onChange={(time) => setForm({ ...form, approval: { ...form.approval, time } })}
                  />
                  <ApprovalSteps
                    label="Payroll"
                    steps={form.approval.payroll}
                    onChange={(payroll) => setForm({ ...form, approval: { ...form.approval, payroll } })}
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-border/40 p-4">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Overtime policy</div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.overtime.enabled}
                    onChange={(e) => setForm({
                      ...form,
                      overtime: { ...form.overtime, enabled: e.target.checked },
                    })}
                  />
                  Overtime enabled
                </label>
                <div className={`grid sm:grid-cols-2 gap-4 ${form.overtime.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Rate multiplier</span>
                    <input
                      type="number"
                      min={1}
                      step={0.1}
                      className={hrInputClass}
                      value={form.overtime.multiplier}
                      onChange={(e) => setForm({
                        ...form,
                        overtime: { ...form.overtime, multiplier: Number(e.target.value) },
                      })}
                    />
                    <span className="text-[11px] text-muted-foreground">e.g. 1.5 = time and a half</span>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Weekly threshold (hours)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      className={hrInputClass}
                      value={form.overtime.thresholdHours}
                      onChange={(e) => setForm({
                        ...form,
                        overtime: { ...form.overtime, thresholdHours: Number(e.target.value) },
                      })}
                    />
                  </label>
                </div>
                <label className={`flex items-center gap-2 text-sm ${form.overtime.enabled ? '' : 'opacity-50'}`}>
                  <input
                    type="checkbox"
                    checked={form.overtime.requiresApproval}
                    disabled={!form.overtime.enabled}
                    onChange={(e) => setForm({
                      ...form,
                      overtime: { ...form.overtime, requiresApproval: e.target.checked },
                    })}
                  />
                  Overtime requires approval
                </label>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="text-amber-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Attendance privacy (Phase 3)</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      GPS is collected only at clock-in/out — never continuous tracking. Biometric mode stays OFF until a DPIA is acknowledged;
                      only template placeholders may be stored (never raw fingerprints/face images). PIN/QR/web alternatives always remain available.
                      Attendance scores never trigger automatic disciplinary decisions.
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.gpsClockEnabled}
                    onChange={(e) => setForm({ ...form, gpsClockEnabled: e.target.checked })}
                  />
                  Enable GPS at clock-in/out
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">GPS purpose notice</span>
                  <textarea
                    className={`${hrTextareaClass} text-xs min-h-[72px]`}
                    value={form.gpsPurposeNotice}
                    onChange={(e) => setForm({ ...form, gpsPurposeNotice: e.target.value })}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">GPS retention (days)</span>
                  <input
                    type="number"
                    min={1}
                    className={hrInputClass}
                    value={form.gpsRetentionDays}
                    onChange={(e) => setForm({ ...form, gpsRetentionDays: Number(e.target.value) })}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Default clock method</span>
                  <select
                    className={hrInputClass}
                    value={form.defaultAttendanceMethod}
                    onChange={(e) => setForm({ ...form, defaultAttendanceMethod: e.target.value })}
                  >
                    <option value="web">Web</option>
                    <option value="pin">PIN</option>
                    <option value="qr">QR</option>
                    <option value="gps">GPS</option>
                    <option value="biometric_stub">Biometric stub (flagged)</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.biometricDpiaAcknowledged}
                    onChange={(e) => setForm({ ...form, biometricDpiaAcknowledged: e.target.checked })}
                  />
                  DPIA acknowledged for biometric time control
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.biometricEnabled}
                    disabled={!form.biometricDpiaAcknowledged}
                    onChange={(e) => setForm({ ...form, biometricEnabled: e.target.checked })}
                  />
                  Enable biometric stub (requires DPIA; OFF by default)
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium shadow-lg shadow-[#D4A017]/20 disabled:opacity-50"
                >
                  <Save size={14} /> {saving ? 'Saving…' : 'Save settings'}
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
