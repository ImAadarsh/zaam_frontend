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
  listSponsorEvents, resolveSponsorEvent, assignSponsorEvent,
  getSponsorProfile, updateSponsorProfile, listSponsorAssignments,
  upsertSponsorAssignment, listEmployees,
} from '@/lib/api';
import { employeeName, formatDate, formatDateTime, hrApiError, isApiMissing, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { AlertTriangle, Shield, Plus } from 'lucide-react';

type Tab = 'queue' | 'assignments' | 'profile';

export default function SponsorCompliancePage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const canWrite = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_ADMIN', 'HR_MANAGER']).hasAccess;
  const [loading, setLoading] = useState(true);
  const [apiMissing, setApiMissing] = useState(false);
  const [tab, setTab] = useState<Tab>('queue');
  const [events, setEvents] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [resolveOpen, setResolveOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [active, setActive] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [resolveForm, setResolveForm] = useState({
    status: 'submitted' as 'submitted' | 'exempt' | 'dismissed',
    resolveReason: '',
    smsReference: '',
    evidenceNotes: '',
  });
  const [assignForm, setAssignForm] = useState({
    employeeId: '',
    isSponsored: true,
    cosNumber: '',
    cosExpiryDate: '',
    socCode: '',
    jobTitleOnCos: '',
    workLocationOnCos: '',
    salaryOnCos: '',
    hoursOnCos: '',
    notes: '',
  });
  const [profileForm, setProfileForm] = useState({
    licenceNumber: '',
    licenceType: '',
    sponsorRating: '',
    licenceExpiry: '',
    keyContactName: '',
    keyContactEmail: '',
    absenceThresholdDays: '10',
    smsNotes: '',
  });

  const orgId = session?.user?.organizationId;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const emp = await listEmployees({ organizationId: orgId });
      setEmployees(emp.data || []);
      try {
        const [evRes, asgRes, prRes] = await Promise.allSettled([
          listSponsorEvents({ organizationId: orgId, status: statusFilter }),
          listSponsorAssignments({ organizationId: orgId }),
          getSponsorProfile({ organizationId: orgId }),
        ]);
        const firstHardFail = [evRes, asgRes, prRes].find(
          (r) => r.status === 'rejected' && !isApiMissing(r.reason)
        ) as PromiseRejectedResult | undefined;
        const anyMissing = [evRes, asgRes, prRes].some(
          (r) => r.status === 'rejected' && isApiMissing(r.reason)
        );
        if (anyMissing && !firstHardFail) {
          setApiMissing(true);
          setEvents([]);
          setAssignments([]);
          setProfile(null);
        } else {
          setApiMissing(false);
          if (evRes.status === 'fulfilled') setEvents(evRes.value.data || []);
          else {
            setEvents([]);
            toast.error(hrApiError(evRes.reason, 'Failed to load sponsor events'));
          }
          if (asgRes.status === 'fulfilled') setAssignments(asgRes.value.data || []);
          else {
            setAssignments([]);
            toast.error(hrApiError(asgRes.reason, 'Failed to load sponsor assignments'));
          }
          if (prRes.status === 'fulfilled') {
            const pr = prRes.value.data || null;
            setProfile(pr);
            setProfileForm({
              licenceNumber: pr?.licenceNumber || '',
              licenceType: pr?.licenceType || '',
              sponsorRating: pr?.sponsorRating || '',
              licenceExpiry: pr?.licenceExpiry ? String(pr.licenceExpiry).slice(0, 10) : '',
              keyContactName: pr?.keyContactName || '',
              keyContactEmail: pr?.keyContactEmail || '',
              absenceThresholdDays: String(pr?.absenceThresholdDays ?? 10),
              smsNotes: pr?.smsNotes || '',
            });
          } else {
            setProfile(null);
            toast.error(hrApiError(prRes.reason, 'Failed to load sponsor profile'));
          }
        }
      } catch (err) {
        if (isApiMissing(err)) setApiMissing(true);
        else toast.error(hrApiError(err, 'Failed to load sponsor data'));
      }
    } finally {
      setLoading(false);
    }
  }, [orgId, statusFilter]);

  useEffect(() => {
    if (!hydrated || !hasAccess) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void load();
  }, [hydrated, hasAccess, session?.accessToken, router, load]);

  async function onResolve(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    setSaving(true);
    try {
      await resolveSponsorEvent(active.id, {
        organizationId: orgId,
        status: resolveForm.status,
        resolveReason: resolveForm.resolveReason,
        smsReference: resolveForm.smsReference || null,
        evidenceNotes: resolveForm.evidenceNotes || null,
      });
      toast.success(
        resolveForm.status === 'submitted'
          ? 'Marked submitted with manual SMS reference (no Home Office call)'
          : `Marked ${resolveForm.status}`
      );
      setResolveOpen(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Resolve failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onAssignSelf(row: any) {
    if (!session?.user?.id) return;
    try {
      await assignSponsorEvent(row.id, { ownerUserId: String(session.user.id), organizationId: orgId });
      toast.success('Assigned to you');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Assign failed'));
    }
  }

  async function onSaveAssignment(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertSponsorAssignment({
        organizationId: orgId,
        employeeId: assignForm.employeeId,
        isSponsored: assignForm.isSponsored,
        cosNumber: assignForm.cosNumber || null,
        cosExpiryDate: assignForm.cosExpiryDate || null,
        socCode: assignForm.socCode || null,
        jobTitleOnCos: assignForm.jobTitleOnCos || null,
        workLocationOnCos: assignForm.workLocationOnCos || null,
        salaryOnCos: assignForm.salaryOnCos ? Number(assignForm.salaryOnCos) : null,
        hoursOnCos: assignForm.hoursOnCos ? Number(assignForm.hoursOnCos) : null,
        notes: assignForm.notes || null,
      });
      toast.success('Sponsor assignment saved');
      setAssignOpen(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSponsorProfile({
        organizationId: orgId,
        ...profileForm,
        absenceThresholdDays: Number(profileForm.absenceThresholdDays),
      });
      toast.success('Sponsor profile updated');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Profile save failed'));
    } finally {
      setSaving(false);
    }
  }

  const eventColumns = useMemo<ColumnDef<any>[]>(() => [
    {
      id: 'employee',
      accessorFn: (r) => employeeName(r.employee),
      header: 'Employee',
      cell: ({ row }) => (
        <Link href={`/hr/employees/${row.original.employeeId}`} className="text-[#D4A017] hover:underline font-medium">
          {employeeName(row.original.employee)}
        </Link>
      ),
    },
    {
      id: 'eventType',
      accessorFn: (r) => r.eventType,
      header: 'Event',
      cell: ({ getValue }) => String(getValue()).replace(/_/g, ' '),
    },
    {
      id: 'detected',
      accessorFn: (r) => r.detectedAt,
      header: 'Detected',
      cell: ({ getValue }) => formatDateTime(getValue() as string),
    },
    {
      id: 'dueBy',
      accessorFn: (r) => r.dueBy || '',
      header: 'Due',
      cell: ({ getValue }) => formatDate(getValue() as string) || '—',
    },
    {
      id: 'status',
      accessorFn: (r) => r.status,
      header: 'Status',
      cell: ({ getValue }) => (
        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(String(getValue()))}`}>
          {String(getValue())}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => row.original.status === 'pending' && canWrite ? (
        <div className="flex gap-2 whitespace-nowrap">
          <button type="button" className="text-xs text-[#D4A017] hover:underline" onClick={() => onAssignSelf(row.original)}>Assign me</button>
          <button
            type="button"
            className="text-xs text-[#D4A017] hover:underline"
            onClick={() => {
              setActive(row.original);
              setResolveForm({ status: 'submitted', resolveReason: '', smsReference: '', evidenceNotes: '' });
              setResolveOpen(true);
            }}
          >
            Resolve
          </button>
        </div>
      ) : (
        <span className="text-xs text-muted-foreground">{row.original.smsReference || '—'}</span>
      ),
    },
  ], [canWrite, orgId, session?.user?.id]);

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Sponsor licence" />
        <main className="p-6 md:p-8 space-y-6">
          {apiMissing && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-amber-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div className="text-sm">
                <div className="font-semibold">Sponsor API not deployed yet</div>
                <div className="text-xs mt-0.5 opacity-80">Run migration 028 and deploy zaam-api.</div>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-800">
            ZAAM creates <strong>review tasks only</strong>. It does <strong>not</strong> submit to Home Office SMS.
            Marking “submitted” requires a manual SMS reference you entered outside ZAAM.
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {(['queue', 'assignments', 'profile'] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium capitalize ${tab === t ? 'bg-[#D4A017]/15 text-[#D4A017]' : 'text-muted-foreground hover:bg-muted/40'}`}
                >
                  {t}
                </button>
              ))}
            </div>
            {canWrite && tab === 'assignments' && (
              <button
                type="button"
                onClick={() => {
                  setAssignForm({
                    employeeId: '', isSponsored: true, cosNumber: '', cosExpiryDate: '',
                    socCode: '', jobTitleOnCos: '', workLocationOnCos: '', salaryOnCos: '', hoursOnCos: '', notes: '',
                  });
                  setAssignOpen(true);
                }}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] text-white text-sm font-medium"
              >
                <Plus size={14} /> Add sponsored worker
              </button>
            )}
          </div>

          {loading && <div className="text-sm text-muted-foreground">Loading…</div>}

          {!loading && tab === 'queue' && (
            <>
              <div className="flex gap-2">
                {['pending', 'submitted', 'exempt', 'dismissed', 'all'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize ${statusFilter === s ? 'bg-muted' : 'text-muted-foreground'}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {events.length === 0 ? (
                <div className="glass-panel rounded-2xl border border-border/50 p-8 text-center text-sm text-muted-foreground">No events in this filter.</div>
              ) : (
                <RichDataTable columns={eventColumns} data={events} searchPlaceholder="Search events…" />
              )}
            </>
          )}

          {!loading && tab === 'assignments' && (
            <div className="space-y-3">
              {assignments.length === 0 && <div className="text-sm text-muted-foreground">No sponsored workers flagged.</div>}
              {assignments.map((a) => (
                <div key={a.id} className="glass-panel rounded-xl border border-border/40 px-4 py-3 flex justify-between gap-3">
                  <div>
                    <Link href={`/hr/employees/${a.employeeId}`} className="font-medium text-sm text-[#D4A017] hover:underline">
                      {employeeName(a.employee)}
                    </Link>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      CoS {a.cosNumber || '—'} · SOC {a.socCode || '—'} · expires {formatDate(a.cosExpiryDate) || '—'}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full h-fit ${statusBadgeClass(Number(a.isSponsored) ? 'active' : 'pending')}`}>
                    {Number(a.isSponsored) ? 'Sponsored' : 'Not sponsored'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!loading && tab === 'profile' && (
            <form onSubmit={onSaveProfile} className="glass-panel rounded-2xl border border-border/50 p-5 space-y-4 max-w-2xl">
              <div className="flex items-center gap-2 text-sm font-semibold"><Shield size={16} className="text-[#D4A017]" /> Org sponsor profile</div>
              {!profileForm.licenceNumber && (
                <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-sm text-muted-foreground">
                  No sponsor licence details configured yet. {canWrite ? 'Fill in the fields below and save to create your org profile.' : 'Ask an HR admin to configure the licence profile.'}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <HrField label="Licence number"><input className={hrInputClass} value={profileForm.licenceNumber} onChange={(e) => setProfileForm({ ...profileForm, licenceNumber: e.target.value })} disabled={!canWrite} /></HrField>
                <HrField label="Licence type"><input className={hrInputClass} value={profileForm.licenceType} onChange={(e) => setProfileForm({ ...profileForm, licenceType: e.target.value })} disabled={!canWrite} /></HrField>
                <HrField label="Rating"><input className={hrInputClass} value={profileForm.sponsorRating} onChange={(e) => setProfileForm({ ...profileForm, sponsorRating: e.target.value })} disabled={!canWrite} /></HrField>
                <HrField label="Licence expiry"><input type="date" className={hrInputClass} value={profileForm.licenceExpiry} onChange={(e) => setProfileForm({ ...profileForm, licenceExpiry: e.target.value })} disabled={!canWrite} /></HrField>
                <HrField label="Key contact"><input className={hrInputClass} value={profileForm.keyContactName} onChange={(e) => setProfileForm({ ...profileForm, keyContactName: e.target.value })} disabled={!canWrite} /></HrField>
                <HrField label="Contact email"><input className={hrInputClass} value={profileForm.keyContactEmail} onChange={(e) => setProfileForm({ ...profileForm, keyContactEmail: e.target.value })} disabled={!canWrite} /></HrField>
                <HrField label="Absence threshold (days)"><input type="number" className={hrInputClass} value={profileForm.absenceThresholdDays} onChange={(e) => setProfileForm({ ...profileForm, absenceThresholdDays: e.target.value })} disabled={!canWrite} /></HrField>
              </div>
              <HrField label="SMS process notes"><textarea className={hrTextareaClass} rows={3} value={profileForm.smsNotes} onChange={(e) => setProfileForm({ ...profileForm, smsNotes: e.target.value })} disabled={!canWrite} /></HrField>
              {canWrite && <HrModalActions onCancel={() => void load()} submitLabel={profileForm.licenceNumber ? 'Save profile' : 'Create profile'} submitting={saving} />}
            </form>
          )}
        </main>
      </div>

      <HrModal open={resolveOpen} onClose={() => setResolveOpen(false)} title="Resolve sponsor event" icon={Shield}>
        <form onSubmit={onResolve} className="space-y-4">
          <div className="text-xs text-muted-foreground">
            {active?.eventType?.replace(/_/g, ' ')} · {employeeName(active?.employee)}
          </div>
          <HrField label="Outcome">
            <select className={hrInputClass} value={resolveForm.status} onChange={(e) => setResolveForm({ ...resolveForm, status: e.target.value as any })}>
              <option value="submitted">Submitted (manual SMS ref)</option>
              <option value="exempt">Exempt</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </HrField>
          <HrField label="Reason (required)">
            <textarea className={hrTextareaClass} required rows={3} value={resolveForm.resolveReason} onChange={(e) => setResolveForm({ ...resolveForm, resolveReason: e.target.value })} />
          </HrField>
          {resolveForm.status === 'submitted' && (
            <HrField label="SMS / Home Office reference (required)">
              <input className={hrInputClass} required value={resolveForm.smsReference} onChange={(e) => setResolveForm({ ...resolveForm, smsReference: e.target.value })} placeholder="Manual reference only" />
            </HrField>
          )}
          <HrField label="Evidence notes">
            <textarea className={hrTextareaClass} rows={2} value={resolveForm.evidenceNotes} onChange={(e) => setResolveForm({ ...resolveForm, evidenceNotes: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setResolveOpen(false)} submitLabel="Resolve" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={assignOpen} onClose={() => setAssignOpen(false)} title="Sponsored worker" icon={Shield}>
        <form onSubmit={onSaveAssignment} className="space-y-4">
          <HrField label="Employee">
            <select className={hrInputClass} required value={assignForm.employeeId} onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })}>
              <option value="">Select…</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)}</option>)}
            </select>
          </HrField>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={assignForm.isSponsored} onChange={(e) => setAssignForm({ ...assignForm, isSponsored: e.target.checked })} /> Currently sponsored
          </label>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="CoS number"><input className={hrInputClass} value={assignForm.cosNumber} onChange={(e) => setAssignForm({ ...assignForm, cosNumber: e.target.value })} /></HrField>
            <HrField label="CoS expiry"><input type="date" className={hrInputClass} value={assignForm.cosExpiryDate} onChange={(e) => setAssignForm({ ...assignForm, cosExpiryDate: e.target.value })} /></HrField>
            <HrField label="SOC code"><input className={hrInputClass} value={assignForm.socCode} onChange={(e) => setAssignForm({ ...assignForm, socCode: e.target.value })} /></HrField>
            <HrField label="Job title on CoS"><input className={hrInputClass} value={assignForm.jobTitleOnCos} onChange={(e) => setAssignForm({ ...assignForm, jobTitleOnCos: e.target.value })} /></HrField>
            <HrField label="Work location on CoS"><input className={hrInputClass} value={assignForm.workLocationOnCos} onChange={(e) => setAssignForm({ ...assignForm, workLocationOnCos: e.target.value })} /></HrField>
            <HrField label="Salary on CoS"><input type="number" className={hrInputClass} value={assignForm.salaryOnCos} onChange={(e) => setAssignForm({ ...assignForm, salaryOnCos: e.target.value })} /></HrField>
            <HrField label="Hours on CoS"><input type="number" step="0.1" className={hrInputClass} value={assignForm.hoursOnCos} onChange={(e) => setAssignForm({ ...assignForm, hoursOnCos: e.target.value })} /></HrField>
          </div>
          <HrField label="Notes"><textarea className={hrTextareaClass} rows={2} value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} /></HrField>
          <HrModalActions onCancel={() => setAssignOpen(false)} submitLabel="Save" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
