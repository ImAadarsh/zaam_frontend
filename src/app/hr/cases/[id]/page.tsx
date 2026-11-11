'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import { getHrErCase, updateHrErCase, addHrErCaseEvent } from '@/lib/api';
import { employeeName, formatDate, formatDateTime, hrApiError, statusBadgeClass } from '@/lib/hr-utils';
import { hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { ArrowLeft, Lock } from 'lucide-react';
import Link from 'next/link';

export default function HrCaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getHrErCase(id);
      setItem(res.data);
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to load case'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!hydrated || !hasAccess) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void load();
  }, [hydrated, hasAccess, session?.accessToken, router, load]);

  async function saveStatus(status: string) {
    try {
      await updateHrErCase(id, { status });
      toast.success('Status updated');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Update failed'));
    }
  }

  async function addNote(ev: React.FormEvent) {
    ev.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try {
      await addHrErCaseEvent(id, { body: note, eventType: 'note', isRestricted: true });
      setNote('');
      toast.success('Note added');
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Failed to add note'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="ER case detail" />
        <main className="p-6 space-y-4 max-w-3xl">
          <Link href="/hr/cases" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft size={16} /> Back to cases
          </Link>

          {loading || !item ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold">{item.title}</h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    {employeeName(item.employee)} · {item.caseType} · opened {formatDate(item.openedAt)}
                  </p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs ${statusBadgeClass(item.status)}`}>
                  {item.status}
                </span>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs flex gap-2 text-muted-foreground">
                <Lock size={14} className="shrink-0 mt-0.5" />
                Restricted notes — not visible to line managers via ordinary search.
              </div>

              {item.summary && (
                <div className="rounded-2xl border p-4 text-sm whitespace-pre-wrap">{item.summary}</div>
              )}

              <div className="flex flex-wrap gap-2">
                {['under_review', 'awaiting_employee', 'resolved', 'closed', 'withdrawn'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void saveStatus(s)}
                    className="h-8 px-3 rounded-lg border text-xs hover:bg-muted"
                  >
                    Mark {s.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>

              <section className="space-y-3">
                <h2 className="font-medium">Timeline</h2>
                <ul className="space-y-2">
                  {(item.events || []).map((ev: any) => (
                    <li key={ev.id} className="rounded-xl border p-3 text-sm">
                      <div className="flex justify-between text-xs text-muted-foreground mb-1">
                        <span>{ev.eventType}</span>
                        <span>{formatDateTime(ev.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{ev.body}</p>
                    </li>
                  ))}
                  {(item.events || []).length === 0 && (
                    <li className="text-sm text-muted-foreground">No events yet</li>
                  )}
                </ul>

                <form onSubmit={addNote} className="space-y-2">
                  <textarea
                    className={hrTextareaClass}
                    rows={3}
                    placeholder="Add restricted note…"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={saving || !note.trim()}
                    className="h-9 px-3 rounded-xl bg-[#D4A017] text-white text-sm disabled:opacity-50"
                  >
                    Add note
                  </button>
                </form>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
