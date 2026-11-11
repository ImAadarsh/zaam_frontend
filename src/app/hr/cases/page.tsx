'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import { listHrErCases, createHrErCase, listEmployees } from '@/lib/api';
import { employeeName, formatDate, hrApiError, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { Lock, Plus, ShieldAlert } from 'lucide-react';

export default function HrCasesPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const orgId = session?.user?.organizationId;
  const [items, setItems] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    caseType: 'grievance',
    title: '',
    summary: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, e] = await Promise.all([
        listHrErCases({ organizationId: orgId, limit: 100 }),
        listEmployees({ organizationId: orgId }),
      ]);
      setItems(c.data || []);
      setEmployees(e.data || []);
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to load ER cases (HR roles only)'));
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

  async function onCreate(ev: React.FormEvent) {
    ev.preventDefault();
    setSaving(true);
    try {
      await createHrErCase({
        ...form,
        restrictedVisibility: true,
        organizationId: orgId,
      });
      toast.success('Case opened (restricted visibility)');
      setOpen(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to create case'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="Employee relations cases" />
        <main className="p-6 space-y-4">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm flex gap-3">
            <Lock className="shrink-0 text-amber-700" size={18} />
            <div>
              <p className="font-medium text-amber-900 dark:text-amber-200">Restricted HR visibility</p>
              <p className="text-muted-foreground mt-1">
                Grievance, disciplinary and absence-review cases are not shown in ordinary manager search.
                Access is limited to HR Admin / HR Manager / Super Admin. Attendance scores never auto-open disciplinary cases.
              </p>
            </div>
          </div>

          <div className="flex justify-between items-center">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <ShieldAlert size={18} /> Cases
            </h2>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-[#D4A017] text-white text-sm"
            >
              <Plus size={16} /> Open case
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <div className="rounded-2xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">Title</th>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Opened</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id} className="border-t hover:bg-muted/30">
                      <td className="p-3">
                        <Link href={`/hr/cases/${c.id}`} className="text-[#D4A017] hover:underline font-medium">
                          {c.title}
                        </Link>
                      </td>
                      <td className="p-3">{employeeName(c.employee)}</td>
                      <td className="p-3">{c.caseType}</td>
                      <td className="p-3">{formatDate(c.openedAt)}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${statusBadgeClass(c.status)}`}>
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted-foreground">No ER cases</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      <HrModal open={open} onClose={() => setOpen(false)} title="Open ER case">
        <form onSubmit={onCreate} className="space-y-3">
          <HrField label="Employee">
            <select className={hrInputClass} required value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{employeeName(e)}</option>
              ))}
            </select>
          </HrField>
          <HrField label="Type">
            <select className={hrInputClass} value={form.caseType} onChange={(e) => setForm({ ...form, caseType: e.target.value })}>
              <option value="grievance">Grievance</option>
              <option value="disciplinary">Disciplinary</option>
              <option value="absence_review">Absence review</option>
              <option value="other">Other</option>
            </select>
          </HrField>
          <HrField label="Title">
            <input className={hrInputClass} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </HrField>
          <HrField label="Summary">
            <textarea className={hrTextareaClass} rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setOpen(false)} submitLabel="Create case" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
