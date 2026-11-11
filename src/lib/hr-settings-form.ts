/** Form ↔ API transforms for HR org settings (never expose raw JSON to HR users). */

export const APPROVER_ROLE_OPTIONS = [
  { value: 'line_manager', label: 'Line manager' },
  { value: 'hr', label: 'HR' },
  { value: 'hr_manager', label: 'HR manager' },
  { value: 'department_head', label: 'Department head' },
  { value: 'finance', label: 'Finance' },
  { value: 'payroll', label: 'Payroll' },
  { value: 'admin', label: 'Admin' },
] as const;

export type ApproverRole = (typeof APPROVER_ROLE_OPTIONS)[number]['value'];

export type ApprovalHierarchyForm = {
  leave: ApproverRole[];
  time: ApproverRole[];
  payroll: ApproverRole[];
};

export type OvertimePolicyForm = {
  enabled: boolean;
  requiresApproval: boolean;
  multiplier: number;
  thresholdHours: number;
};

export type HrSettingsFormState = {
  defaultPayFrequency: string;
  holidayYearStartMonth: number;
  unpaidBreakDefaultMinutes: number;
  rtwReminderDays: number[];
  approval: ApprovalHierarchyForm;
  overtime: OvertimePolicyForm;
  biometricEnabled: boolean;
  biometricDpiaAcknowledged: boolean;
  gpsClockEnabled: boolean;
  gpsPurposeNotice: string;
  gpsRetentionDays: number;
  defaultAttendanceMethod: string;
};

const DEFAULT_APPROVAL: ApprovalHierarchyForm = {
  leave: ['line_manager', 'hr'],
  time: ['line_manager'],
  payroll: ['hr', 'payroll'],
};

const DEFAULT_OVERTIME: OvertimePolicyForm = {
  enabled: true,
  requiresApproval: true,
  multiplier: 1.5,
  thresholdHours: 40,
};

function asObject(raw: unknown): Record<string, unknown> {
  if (raw == null || raw === '') return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      /* ignore */
    }
  }
  return {};
}

function normalizeRoleList(raw: unknown, fallback: ApproverRole[]): ApproverRole[] {
  const known = new Set(APPROVER_ROLE_OPTIONS.map((o) => o.value));
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,\s>→\-]+/).map((s) => s.trim()).filter(Boolean)
      : [];
  const roles = list
    .map((r) => String(r).trim().toLowerCase().replace(/\s+/g, '_'))
    .filter((r): r is ApproverRole => known.has(r as ApproverRole));
  return roles.length ? roles : [...fallback];
}

export function parseReminderDays(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw.map(Number).filter((n) => !Number.isNaN(n) && n > 0);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(Number).filter((n) => !Number.isNaN(n) && n > 0);
      }
    } catch {
      /* csv */
    }
    return raw
      .split(/[,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);
  }
  return [90, 60, 30];
}

export function parseApprovalHierarchy(raw: unknown): ApprovalHierarchyForm {
  const obj = asObject(raw);
  return {
    leave: normalizeRoleList(obj.leave ?? obj.Leave, DEFAULT_APPROVAL.leave),
    time: normalizeRoleList(
      obj.time ?? obj.timesheet ?? obj.Time ?? obj.attendance,
      DEFAULT_APPROVAL.time
    ),
    payroll: normalizeRoleList(obj.payroll ?? obj.Payroll ?? obj.pay, DEFAULT_APPROVAL.payroll),
  };
}

export function parseOvertimePolicy(raw: unknown): OvertimePolicyForm {
  const obj = asObject(raw);
  const multiplier = Number(obj.multiplier ?? obj.rateMultiplier ?? DEFAULT_OVERTIME.multiplier);
  const thresholdHours = Number(
    obj.thresholdHours ?? obj.threshold_hours ?? obj.weeklyThresholdHours ?? DEFAULT_OVERTIME.thresholdHours
  );
  const requiresApproval =
    obj.requiresApproval === undefined && obj.requires_approval === undefined
      ? DEFAULT_OVERTIME.requiresApproval
      : Boolean(obj.requiresApproval ?? obj.requires_approval);
  const enabled =
    obj.enabled === undefined
      ? true
      : Boolean(obj.enabled);
  return {
    enabled,
    requiresApproval,
    multiplier: Number.isFinite(multiplier) && multiplier > 0 ? multiplier : DEFAULT_OVERTIME.multiplier,
    thresholdHours:
      Number.isFinite(thresholdHours) && thresholdHours >= 0
        ? thresholdHours
        : DEFAULT_OVERTIME.thresholdHours,
  };
}

export function approvalToApi(form: ApprovalHierarchyForm): Record<string, string[]> {
  return {
    leave: form.leave,
    timesheet: form.time,
    time: form.time,
    payroll: form.payroll,
  };
}

export function overtimeToApi(form: OvertimePolicyForm): Record<string, unknown> {
  return {
    enabled: form.enabled,
    requiresApproval: form.requiresApproval,
    multiplier: form.multiplier,
    thresholdHours: form.thresholdHours,
  };
}

export function defaultHrSettingsForm(): HrSettingsFormState {
  return {
    defaultPayFrequency: 'monthly',
    holidayYearStartMonth: 1,
    unpaidBreakDefaultMinutes: 30,
    rtwReminderDays: [90, 60, 30],
    approval: { ...DEFAULT_APPROVAL, leave: [...DEFAULT_APPROVAL.leave], time: [...DEFAULT_APPROVAL.time], payroll: [...DEFAULT_APPROVAL.payroll] },
    overtime: { ...DEFAULT_OVERTIME },
    biometricEnabled: false,
    biometricDpiaAcknowledged: false,
    gpsClockEnabled: false,
    gpsPurposeNotice:
      'Location is collected only at clock-in/out to verify you are at an authorised work site. It is not used for continuous tracking.',
    gpsRetentionDays: 90,
    defaultAttendanceMethod: 'web',
  };
}

export function settingsFromApi(data: Record<string, any>): HrSettingsFormState {
  const base = defaultHrSettingsForm();
  return {
    defaultPayFrequency: String(data.defaultPayFrequency || data.default_pay_frequency || base.defaultPayFrequency),
    holidayYearStartMonth: Number(data.holidayYearStartMonth ?? data.holiday_year_start_month ?? base.holidayYearStartMonth),
    unpaidBreakDefaultMinutes: Number(
      data.unpaidBreakDefaultMinutes ?? data.unpaid_break_default_minutes ?? base.unpaidBreakDefaultMinutes
    ),
    rtwReminderDays: parseReminderDays(data.rtwReminderDaysJson ?? data.rtw_reminder_days_json),
    approval: parseApprovalHierarchy(data.approvalHierarchyJson ?? data.approval_hierarchy_json),
    overtime: parseOvertimePolicy(data.overtimePolicyJson ?? data.overtime_policy_json),
    biometricEnabled: Boolean(data.biometricEnabled),
    biometricDpiaAcknowledged: Boolean(data.biometricDpiaAcknowledged),
    gpsClockEnabled: Boolean(data.gpsClockEnabled),
    gpsPurposeNotice: String(data.gpsPurposeNotice || base.gpsPurposeNotice),
    gpsRetentionDays: Number(data.gpsRetentionDays ?? base.gpsRetentionDays),
    defaultAttendanceMethod: String(data.defaultAttendanceMethod || base.defaultAttendanceMethod),
  };
}
