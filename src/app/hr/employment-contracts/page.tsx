'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import {
  listEmploymentContracts,
  createEmploymentContract,
  updateEmploymentContract,
  deleteEmploymentContract,
  sendEmploymentContract,
  supersedeEmploymentContract,
  listEmployees,
  listBusinessUnits,
  listLocations,
  listCostCenters,
  type EmploymentContractStatus,
} from '@/lib/api';
import { employeeName, formatDate, hrApiError, isApiMissing, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { RichDataTable } from '@/components/rich-data-table';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import { ColumnDef } from '@tanstack/react-table';
import { FileSignature, FileText, Pencil, Plus, Send, Trash2 } from 'lucide-react';

const CONTRACT_STATUSES: { value: EmploymentContractStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'pending_approval', label: 'Pending approval' },
  { value: 'sent', label: 'Sent' },
  { value: 'viewed', label: 'Viewed' },
  { value: 'signed', label: 'Signed' },
  { value: 'declined', label: 'Declined' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'superseded', label: 'Superseded' },
  { value: 'terminated', label: 'Terminated' },
];

const SEND_STATUSES = new Set<EmploymentContractStatus>(['draft', 'pending_approval', 'active']);
const NO_SUPERSEDE_STATUSES = new Set<EmploymentContractStatus>(['superseded', 'terminated', 'expired']);

type EmploymentContract = {
  id: string;
  jobTitle: string;
  department?: string;
  contractType: 'permanent' | 'fixed_term' | 'contract' | 'zero_hours';
  startDate: string;
  endDate?: string;
  salaryAmount: number;
  salaryCurrency: string;
  salaryPeriod: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'annual';
  status: EmploymentContractStatus;
  signedAt?: string | null;
  signed_at?: string | null;
  sentAt?: string | null;
  sent_at?: string | null;
  employee?: { id: string; firstName: string; lastName: string };
  businessUnit?: { id: string; name: string };
};

const defaultForm = {
  employeeId: '',
  businessUnitId: '',
  locationId: '',
  costCenterId: '',
  jobTitle: '',
  department: '',
  reportingTo: '',
  contractType: 'permanent' as 'permanent' | 'fixed_term' | 'contract' | 'zero_hours',
  startDate: '',
  endDate: '',
  salaryAmount: '' as unknown as number,
  salaryCurrency: 'GBP',
  salaryPeriod: 'annual' as 'hourly' | 'daily' | 'weekly' | 'monthly' | 'annual',
  workingHoursPerWeek: '',
  probationPeriodDays: '',
  noticePeriodDays: '',
  contractDocumentUrl: '',
  isCurrent: true,
  status: 'draft' as EmploymentContractStatus,
};

export default function EmploymentContractsPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER']);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<EmploymentContract[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [businessUnits, setBusinessUnits] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [costCenters, setCostCenters] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [editing, setEditing] = useState<EmploymentContract | null>(null);
  const [editForm, setEditForm] = useState({ ...defaultForm, employeeId: undefined as string | undefined });
  const [confirmDel, setConfirmDel] = useState<EmploymentContract | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const orgId = session?.user?.organizationId;

  const reloadContracts = useCallback(async () => {
    const res = await listEmploymentContracts({});
    setItems(res.data || []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [contractsRes, empRes, costRes] = await Promise.all([
        listEmploymentContracts({}),
        listEmployees({ organizationId: orgId }),
        listCostCenters({ organizationId: orgId }),
      ]);
      setItems(contractsRes.data || []);
      setEmployees(empRes.data || []);
      setCostCenters(costRes.data || []);

      if (orgId) {
        try {
          const buRes = await listBusinessUnits(orgId);
          setBusinessUnits(buRes.data || []);
          if (buRes.data?.length > 0) {
            const locRes = await listLocations(buRes.data[0].id, orgId);
            setLocations(locRes.data || []);
          }
        } catch (e) {
          console.error('Failed to load business units:', e);
        }
      }
    } catch (e) {
      toast.error(hrApiError(e, 'Failed to load employment contracts'));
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
  }, [hydrated, hasAccess, router, session?.accessToken, load]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.employeeId || !form.businessUnitId || !form.jobTitle || !form.startDate || !(Number(form.salaryAmount) > 0)) {
      toast.error('Please fill in required fields (salary must be greater than zero — no default wage)');
      return;
    }
    setSaving(true);
    try {
      await createEmploymentContract({
        ...form,
        salaryAmount: parseFloat(form.salaryAmount.toString()),
        workingHoursPerWeek: form.workingHoursPerWeek ? parseFloat(form.workingHoursPerWeek) : undefined,
        probationPeriodDays: form.probationPeriodDays ? parseInt(form.probationPeriodDays, 10) : undefined,
        noticePeriodDays: form.noticePeriodDays ? parseInt(form.noticePeriodDays, 10) : undefined,
      });
      toast.success('Employment contract created');
      setShowCreate(false);
      setForm(defaultForm);
      await reloadContracts();
    } catch (e) {
      toast.error(hrApiError(e, 'Failed to create employment contract'));
    } finally {
      setSaving(false);
    }
  }

  async function onUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editForm.jobTitle || !editForm.startDate) {
      toast.error('Please fill in required fields');
      return;
    }
    setSaving(true);
    try {
      await updateEmploymentContract(editing.id, {
        ...editForm,
        salaryAmount: editForm.salaryAmount ? parseFloat(editForm.salaryAmount.toString()) : undefined,
        workingHoursPerWeek: editForm.workingHoursPerWeek ? parseFloat(editForm.workingHoursPerWeek) : undefined,
        probationPeriodDays: editForm.probationPeriodDays ? parseInt(editForm.probationPeriodDays, 10) : undefined,
        noticePeriodDays: editForm.noticePeriodDays ? parseInt(editForm.noticePeriodDays, 10) : undefined,
      });
      toast.success('Employment contract updated');
      setEditing(null);
      await reloadContracts();
    } catch (e) {
      toast.error(hrApiError(e, 'Failed to update employment contract'));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!confirmDel) return;
    setSaving(true);
    try {
      await deleteEmploymentContract(confirmDel.id);
      toast.success('Employment contract deleted');
      setConfirmDel(null);
      await reloadContracts();
    } catch (e) {
      toast.error(hrApiError(e, 'Failed to delete employment contract'));
    } finally {
      setSaving(false);
    }
  }

  async function onSendContract(id: string) {
    setActionId(id);
    try {
      await sendEmploymentContract(id);
      toast.success('Contract sent for signature');
      await reloadContracts();
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Send endpoint not live yet' : hrApiError(err, 'Send failed'));
    } finally {
      setActionId(null);
    }
  }

  async function onSupersede(id: string) {
    if (!window.confirm('Mark this contract as superseded and prepare a new version?')) return;
    setActionId(id);
    try {
      await supersedeEmploymentContract(id);
      toast.success('Contract superseded');
      await reloadContracts();
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Supersede endpoint not live yet' : hrApiError(err, 'Failed to supersede'));
    } finally {
      setActionId(null);
    }
  }

  function openEdit(item: EmploymentContract) {
    setEditing(item);
    setEditForm({
      employeeId: item.employee?.id,
      businessUnitId: (item as any).businessUnit?.id || '',
      locationId: (item as any).location?.id || '',
      costCenterId: (item as any).costCenter?.id || '',
      jobTitle: item.jobTitle,
      department: item.department || '',
      reportingTo: (item as any).reportingTo?.id || '',
      contractType: item.contractType,
      startDate: item.startDate,
      endDate: item.endDate || '',
      salaryAmount: item.salaryAmount,
      salaryCurrency: item.salaryCurrency,
      salaryPeriod: item.salaryPeriod,
      workingHoursPerWeek: (item as any).workingHoursPerWeek?.toString() || '',
      probationPeriodDays: (item as any).probationPeriodDays?.toString() || '',
      noticePeriodDays: (item as any).noticePeriodDays?.toString() || '',
      contractDocumentUrl: (item as any).contractDocumentUrl || '',
      isCurrent: (item as any).isCurrent ?? true,
      status: item.status,
    });
  }

  const columns = useMemo<ColumnDef<EmploymentContract>[]>(() => [
    {
      accessorKey: 'employee',
      header: 'Employee',
      cell: ({ row }) => {
        const emp = row.original.employee;
        if (!emp?.id) return '—';
        return (
          <Link href={`/hr/employees/${emp.id}`} className="text-[#D4A017] hover:underline font-medium">
            {employeeName(emp)}
          </Link>
        );
      },
    },
    { accessorKey: 'jobTitle', header: 'Job title' },
    {
      accessorKey: 'contractType',
      header: 'Type',
      cell: ({ row }) => <span className="capitalize">{row.original.contractType.replace(/_/g, ' ')}</span>,
    },
    {
      accessorKey: 'startDate',
      header: 'Start',
      cell: ({ row }) => formatDate(row.original.startDate),
    },
    {
      id: 'sentAt',
      header: 'Sent',
      cell: ({ row }) => {
        const sent = row.original.sentAt || row.original.sent_at;
        return sent ? formatDate(sent) : <span className="text-muted-foreground">—</span>;
      },
    },
    {
      id: 'signedAt',
      header: 'Signed',
      cell: ({ row }) => {
        const signed = row.original.signedAt || row.original.signed_at;
        return signed ? formatDate(signed) : <span className="text-muted-foreground">—</span>;
      },
    },
    {
      accessorKey: 'salaryAmount',
      header: 'Salary',
      cell: ({ row }) =>
        `${row.original.salaryCurrency} ${row.original.salaryAmount.toLocaleString('en-GB', { minimumFractionDigits: 2 })}/${row.original.salaryPeriod}`,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(row.original.status)}`}>
          {String(row.original.status).replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const item = row.original;
        const status = item.status;
        const busy = actionId === item.id;
        return (
          <div className="flex items-center gap-1 justify-end">
            {hasAccess && SEND_STATUSES.has(status) && (
              <button
                type="button"
                title="Send for signature"
                disabled={busy}
                onClick={() => void onSendContract(item.id)}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-border text-xs font-medium hover:border-[#D4A017]/40 disabled:opacity-50"
              >
                <Send size={12} /> Send
              </button>
            )}
            {hasAccess && !NO_SUPERSEDE_STATUSES.has(status) && (
              <button
                type="button"
                title="Supersede contract"
                disabled={busy}
                onClick={() => void onSupersede(item.id)}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-border text-xs font-medium hover:border-[#D4A017]/40 disabled:opacity-50"
              >
                <FileSignature size={12} /> Supersede
              </button>
            )}
            <button type="button" onClick={() => openEdit(item)} className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-[#D4A017]" title="Edit">
              <Pencil size={15} />
            </button>
            <button type="button" onClick={() => setConfirmDel(item)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-600" title="Delete">
              <Trash2 size={15} />
            </button>
          </div>
        );
      },
    },
  ], [hasAccess, actionId]);

  if (!hydrated || loading) {
    return (
      <div className="min-h-screen app-surface">
        <Sidebar />
        <div className="flex flex-col overflow-hidden lg:ml-[280px]">
          <Header title="HR · Employment Contracts" />
          <main className="flex-1 overflow-auto p-6 md:p-8">
            <div className="text-muted-foreground text-sm">Loading…</div>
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
          <Header title="HR · Employment Contracts" />
          <main className="flex-1 overflow-auto p-6 md:p-8">
            <div className="text-center text-muted-foreground">Access denied</div>
          </main>
        </div>
      </div>
    );
  }

  const statusSelect = (value: EmploymentContractStatus, onChange: (v: EmploymentContractStatus) => void) => (
    <select className={hrInputClass} value={value} onChange={(e) => onChange(e.target.value as EmploymentContractStatus)}>
      {CONTRACT_STATUSES.map((s) => (
        <option key={s.value} value={s.value}>{s.label}</option>
      ))}
    </select>
  );

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Employment Contracts" />
        <main className="p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Employment contracts</h1>
              <p className="text-sm text-muted-foreground mt-1">E-sign workflow: draft → send → signed / active. Supersede when issuing a new version.</p>
            </div>
            <button
              type="button"
              onClick={() => { setForm(defaultForm); setShowCreate(true); }}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium shadow-lg shadow-[#D4A017]/20"
            >
              <Plus size={14} /> New contract
            </button>
          </div>

          <section className="glass-panel rounded-2xl border border-border/50 overflow-hidden">
            <div className="px-5 py-4 border-b border-border/50 flex items-center gap-2 font-semibold text-sm">
              <FileText size={16} className="text-[#D4A017]" /> All contracts
              <span className="ml-auto text-xs text-muted-foreground font-normal">{items.length} total</span>
            </div>
            <div className="p-4">
              <RichDataTable data={items} columns={columns} searchPlaceholder="Search contracts…" />
            </div>
          </section>
        </main>
      </div>

      <HrModal open={showCreate} onClose={() => setShowCreate(false)} title="Create employment contract" icon={Plus} wide>
        <form onSubmit={onCreate} className="space-y-4">
          <HrField label="Employee *">
            <select className={hrInputClass} required value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
              <option value="">Select…</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{employeeName(emp)} ({emp.employeeNumber})</option>
              ))}
            </select>
          </HrField>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Business unit *">
              <select className={hrInputClass} required value={form.businessUnitId} onChange={(e) => setForm({ ...form, businessUnitId: e.target.value })}>
                <option value="">Select…</option>
                {businessUnits.map((bu) => <option key={bu.id} value={bu.id}>{bu.name}</option>)}
              </select>
            </HrField>
            <HrField label="Location">
              <select className={hrInputClass} value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>
                <option value="">None</option>
                {locations.map((loc) => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
              </select>
            </HrField>
          </div>
          <HrField label="Job title *">
            <input type="text" className={hrInputClass} required value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
          </HrField>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Contract type *">
              <select className={hrInputClass} value={form.contractType} onChange={(e) => setForm({ ...form, contractType: e.target.value as typeof form.contractType })}>
                <option value="permanent">Permanent</option>
                <option value="fixed_term">Fixed term</option>
                <option value="contract">Contract</option>
                <option value="zero_hours">Zero hours</option>
              </select>
            </HrField>
            <HrField label="Status">{statusSelect(form.status, (v) => setForm({ ...form, status: v }))}</HrField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Start date *">
              <input type="date" className={hrInputClass} required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </HrField>
            <HrField label="End date">
              <input type="date" className={hrInputClass} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </HrField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <HrField label="Salary * (manual — no default)">
              <input
                type="number"
                step="0.01"
                min="0.01"
                className={hrInputClass}
                required
                value={form.salaryAmount === 0 || form.salaryAmount == null ? '' : form.salaryAmount}
                onChange={(e) =>
                  setForm({
                    ...form,
                    salaryAmount: e.target.value === '' ? ('' as unknown as number) : parseFloat(e.target.value),
                  })
                }
                placeholder="Enter negotiated rate"
              />
            </HrField>
            <HrField label="Currency">
              <input type="text" className={hrInputClass} maxLength={3} value={form.salaryCurrency} onChange={(e) => setForm({ ...form, salaryCurrency: e.target.value.toUpperCase() })} />
            </HrField>
            <HrField label="Period">
              <select className={hrInputClass} value={form.salaryPeriod} onChange={(e) => setForm({ ...form, salaryPeriod: e.target.value as typeof form.salaryPeriod })}>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </select>
            </HrField>
          </div>
          <HrModalActions onCancel={() => setShowCreate(false)} submitLabel="Create" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={!!editing} onClose={() => setEditing(null)} title="Edit employment contract" icon={Pencil} wide>
        <form onSubmit={onUpdate} className="space-y-4">
          <HrField label="Job title *">
            <input type="text" className={hrInputClass} required value={editForm.jobTitle} onChange={(e) => setEditForm({ ...editForm, jobTitle: e.target.value })} />
          </HrField>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Contract type">
              <select className={hrInputClass} value={editForm.contractType} onChange={(e) => setEditForm({ ...editForm, contractType: e.target.value as typeof editForm.contractType })}>
                <option value="permanent">Permanent</option>
                <option value="fixed_term">Fixed term</option>
                <option value="contract">Contract</option>
                <option value="zero_hours">Zero hours</option>
              </select>
            </HrField>
            <HrField label="Status">{statusSelect(editForm.status, (v) => setEditForm({ ...editForm, status: v }))}</HrField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Start date">
              <input type="date" className={hrInputClass} value={editForm.startDate} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} />
            </HrField>
            <HrField label="End date">
              <input type="date" className={hrInputClass} value={editForm.endDate} onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })} />
            </HrField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <HrField label="Salary">
              <input type="number" step="0.01" className={hrInputClass} value={editForm.salaryAmount} onChange={(e) => setEditForm({ ...editForm, salaryAmount: parseFloat(e.target.value) || 0 })} />
            </HrField>
            <HrField label="Currency">
              <input type="text" className={hrInputClass} maxLength={3} value={editForm.salaryCurrency} onChange={(e) => setEditForm({ ...editForm, salaryCurrency: e.target.value.toUpperCase() })} />
            </HrField>
            <HrField label="Period">
              <select className={hrInputClass} value={editForm.salaryPeriod} onChange={(e) => setEditForm({ ...editForm, salaryPeriod: e.target.value as typeof editForm.salaryPeriod })}>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </select>
            </HrField>
          </div>
          <HrModalActions onCancel={() => setEditing(null)} submitLabel="Update" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Delete contract?" icon={Trash2}>
        <p className="text-sm text-muted-foreground mb-4">
          Delete the contract for {confirmDel?.employee ? employeeName(confirmDel.employee) : 'this employee'}? This cannot be undone.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void onDelete()}
            disabled={saving}
            className="flex-1 h-10 rounded-xl bg-destructive text-destructive-foreground text-sm font-medium hover:bg-destructive/90 disabled:opacity-50"
          >
            Delete
          </button>
          <button type="button" onClick={() => setConfirmDel(null)} className="px-4 h-10 rounded-xl border border-border text-sm hover:bg-muted">
            Cancel
          </button>
        </div>
      </HrModal>
    </div>
  );
}
