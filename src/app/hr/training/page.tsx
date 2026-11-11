'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import {
  listHrTrainingCourses,
  createHrTrainingCourse,
  seedHrTrainingCourseDefaults,
  listHrTrainingRecords,
  createHrTrainingRecord,
  syncHrTrainingExpiry,
  listEmployees,
} from '@/lib/api';
import { employeeName, formatDate, hrApiError } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { BookOpen, GraduationCap, Plus, RefreshCw, Sparkles } from 'lucide-react';

export default function HrTrainingPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const orgId = session?.user?.organizationId;
  const [tab, setTab] = useState<'records' | 'courses' | 'expiry'>('records');
  const [courses, setCourses] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [expiring, setExpiring] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [openCourse, setOpenCourse] = useState(false);
  const [openRecord, setOpenRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '',
    code: '',
    category: '',
    validityMonths: '12',
    isMandatory: false,
  });
  const [recordForm, setRecordForm] = useState({
    employeeId: '',
    courseId: '',
    completedAt: '',
    status: 'completed',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, r, e, x] = await Promise.all([
        listHrTrainingCourses({ organizationId: orgId }),
        listHrTrainingRecords({ organizationId: orgId, limit: 200 }),
        listEmployees({ organizationId: orgId }),
        listHrTrainingRecords({ organizationId: orgId, expiringWithinDays: 60, limit: 100 }),
      ]);
      setCourses(c.data || []);
      setRecords(r.data || []);
      setEmployees(e.data || []);
      setExpiring(x.data || []);
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to load training'));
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

  async function saveCourse(ev: React.FormEvent) {
    ev.preventDefault();
    setSaving(true);
    try {
      const created = await createHrTrainingCourse({
        title: courseForm.title,
        code: courseForm.code || null,
        category: courseForm.category || null,
        validityMonths: courseForm.validityMonths ? Number(courseForm.validityMonths) : null,
        isMandatory: courseForm.isMandatory,
        organizationId: orgId,
      });
      toast.success('Course created');
      setOpenCourse(false);
      setCourseForm({ title: '', code: '', category: '', validityMonths: '12', isMandatory: false });
      await load();
      if (created?.data?.id) {
        setRecordForm((f) => ({ ...f, courseId: String(created.data.id) }));
      }
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to create course'));
    } finally {
      setSaving(false);
    }
  }

  async function saveRecord(ev: React.FormEvent) {
    ev.preventDefault();
    if (!recordForm.courseId) {
      toast.error('Create or select a course first');
      return;
    }
    setSaving(true);
    try {
      await createHrTrainingRecord({
        employeeId: recordForm.employeeId,
        courseId: recordForm.courseId,
        completedAt: recordForm.completedAt || null,
        status: recordForm.status,
        organizationId: orgId,
      });
      toast.success('Training record saved');
      setOpenRecord(false);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to save record'));
    } finally {
      setSaving(false);
    }
  }

  async function syncExpiry() {
    try {
      const res = await syncHrTrainingExpiry({ withinDays: 60, organizationId: orgId });
      toast.success(
        `Expiry sync: ${res.data.alertsCreated} alerts, ${res.data.tasksCreated} tasks, ${res.data.expiredMarked} expired`
      );
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Sync failed'));
    }
  }

  async function seedDefaults() {
    setSeeding(true);
    try {
      const res = await seedHrTrainingCourseDefaults({ organizationId: orgId });
      toast.success(
        res.data.created > 0
          ? `Added ${res.data.created} starter course${res.data.created === 1 ? '' : 's'} (${res.data.total} total)`
          : `Starter courses already loaded (${res.data.total} courses)`
      );
      setTab('courses');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Could not load starter courses'));
    } finally {
      setSeeding(false);
    }
  }

  function openNewCourse() {
    setTab('courses');
    setOpenCourse(true);
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="Training & certificates" />
        <main className="p-6 space-y-4">
          <p className="text-sm text-muted-foreground max-w-3xl">
            Define <strong className="font-medium text-foreground">courses</strong> first (or load UK starter courses), then assign
            completion <strong className="font-medium text-foreground">records</strong> to employees. Expiry follows each course&apos;s
            validity months.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {(['records', 'courses', 'expiry'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`h-9 px-3 rounded-xl text-sm ${
                    tab === t ? 'bg-[#D4A017] text-white' : 'bg-muted text-foreground'
                  }`}
                >
                  {t === 'records' ? 'Records' : t === 'courses' ? `Courses (${courses.length})` : 'Expiry queue'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void syncExpiry()}
                className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-sm"
              >
                <RefreshCw size={16} /> Sync expiry alerts
              </button>
              {courses.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void seedDefaults()}
                  className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-[#D4A017]/40 text-sm"
                >
                  <Sparkles size={16} /> {seeding ? 'Loading…' : 'Load starter courses'}
                </button>
              )}
              <button
                type="button"
                onClick={openNewCourse}
                className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-sm"
              >
                <BookOpen size={16} /> New course
              </button>
              <button
                type="button"
                onClick={() => {
                  if (courses.length === 0) {
                    toast.message('Add a course first (or load starter courses)');
                    setTab('courses');
                    return;
                  }
                  setOpenRecord(true);
                }}
                className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-[#D4A017] text-white text-sm"
              >
                <Plus size={16} /> Record
              </button>
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : tab === 'courses' ? (
            <div className="rounded-2xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">Code</th>
                    <th className="p-3">Title</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Validity (months)</th>
                    <th className="p-3">Mandatory</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((c) => (
                    <tr key={c.id} className="border-t">
                      <td className="p-3 font-mono text-xs">{c.code || '—'}</td>
                      <td className="p-3">{c.title}</td>
                      <td className="p-3">{c.category || '—'}</td>
                      <td className="p-3">{c.validityMonths ?? '—'}</td>
                      <td className="p-3">{c.isMandatory ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                  {courses.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-muted-foreground">
                        <BookOpen className="mx-auto mb-3 opacity-40" size={36} />
                        <p className="font-medium text-foreground mb-1">No courses yet</p>
                        <p className="text-sm mb-4">
                          Course names power the dropdown when you assign training. Create your own or load common UK starters
                          (Fire Safety, Manual Handling, Food Hygiene, GDPR, …).
                        </p>
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            disabled={seeding}
                            onClick={() => void seedDefaults()}
                            className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-[#D4A017] text-white text-sm"
                          >
                            <Sparkles size={16} /> {seeding ? 'Loading…' : 'Load starter courses'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpenCourse(true)}
                            className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border text-sm"
                          >
                            <Plus size={16} /> Custom course
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Course</th>
                    <th className="p-3">Completed</th>
                    <th className="p-3">Expiry</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(tab === 'expiry' ? expiring : records).map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-3">{employeeName(r.employee)}</td>
                      <td className="p-3">{r.course?.title || '—'}</td>
                      <td className="p-3">{formatDate(r.completedAt)}</td>
                      <td className="p-3">{formatDate(r.expiryAt)}</td>
                      <td className="p-3">{r.status}</td>
                    </tr>
                  ))}
                  {(tab === 'expiry' ? expiring : records).length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-muted-foreground">
                        <GraduationCap className="mx-auto mb-2 opacity-40" />
                        {tab === 'expiry' ? (
                          'No training expiries in the next 60 days'
                        ) : courses.length === 0 ? (
                          <>
                            <p className="mb-3">Add courses before recording completions.</p>
                            <button
                              type="button"
                              onClick={() => setTab('courses')}
                              className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-[#D4A017] text-white text-sm"
                            >
                              Go to Courses
                            </button>
                          </>
                        ) : (
                          'No training records yet — tap Record to assign a course to an employee'
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      <HrModal open={openCourse} onClose={() => setOpenCourse(false)} title="New training course">
        <form onSubmit={saveCourse} className="space-y-3">
          <HrField label="Course name / title">
            <input
              className={hrInputClass}
              required
              placeholder="e.g. Food Hygiene Level 2"
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
            />
          </HrField>
          <div className="grid grid-cols-2 gap-3">
            <HrField label="Code">
              <input
                className={hrInputClass}
                placeholder="e.g. FH2"
                value={courseForm.code}
                onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
              />
            </HrField>
            <HrField label="Category">
              <input
                className={hrInputClass}
                placeholder="e.g. Food Safety"
                value={courseForm.category}
                onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
              />
            </HrField>
          </div>
          <HrField label="Validity months" hint="Used to set certificate expiry when a record is completed.">
            <input
              className={hrInputClass}
              type="number"
              min={1}
              value={courseForm.validityMonths}
              onChange={(e) => setCourseForm({ ...courseForm, validityMonths: e.target.value })}
            />
          </HrField>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={courseForm.isMandatory}
              onChange={(e) => setCourseForm({ ...courseForm, isMandatory: e.target.checked })}
            />
            Mandatory for staff
          </label>
          <HrModalActions onCancel={() => setOpenCourse(false)} submitLabel="Create course" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={openRecord} onClose={() => setOpenRecord(false)} title="Assign / complete training">
        <form onSubmit={saveRecord} className="space-y-3">
          <HrField label="Employee">
            <select
              className={hrInputClass}
              required
              value={recordForm.employeeId}
              onChange={(e) => setRecordForm({ ...recordForm, employeeId: e.target.value })}
            >
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {employeeName(e)}
                </option>
              ))}
            </select>
          </HrField>
          <HrField label="Course">
            {courses.length === 0 ? (
              <div className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground space-y-2">
                <p>No courses in the catalogue yet.</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void seedDefaults()}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#D4A017] text-white text-xs"
                  >
                    <Sparkles size={14} /> Load starters
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenRecord(false);
                      openNewCourse();
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs"
                  >
                    <Plus size={14} /> New course
                  </button>
                </div>
              </div>
            ) : (
              <select
                className={hrInputClass}
                required
                value={recordForm.courseId}
                onChange={(e) => setRecordForm({ ...recordForm, courseId: e.target.value })}
              >
                <option value="">Select…</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                    {c.code ? ` (${c.code})` : ''}
                  </option>
                ))}
              </select>
            )}
          </HrField>
          <HrField label="Completed at">
            <input
              className={hrInputClass}
              type="date"
              value={recordForm.completedAt}
              onChange={(e) => setRecordForm({ ...recordForm, completedAt: e.target.value })}
            />
          </HrField>
          <HrModalActions onCancel={() => setOpenRecord(false)} submitLabel="Save record" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
