'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { RichDataTable } from '@/components/rich-data-table';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import {
  listHrMessageThreads, getHrMessageThread, createHrMessageThread, postHrMessage,
  createHrAnnouncement, listHrAnnouncements, listEmployees,
  type HrMessageThread, type HrAnnouncement,
} from '@/lib/api';
import { employeeName, formatDateTime, hrApiError, isApiMissing, statusBadgeClass } from '@/lib/hr-utils';
import { HrModal, HrField, HrModalActions, hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { AlertTriangle, CheckCircle2, Megaphone, MessageSquare, Plus, Send } from 'lucide-react';

export default function HrMessagesPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']);
  const [loading, setLoading] = useState(true);
  const [apiMissing, setApiMissing] = useState(false);
  const [view, setView] = useState<'threads' | 'announcements'>('threads');
  const [threads, setThreads] = useState<HrMessageThread[]>([]);
  const [announcements, setAnnouncements] = useState<HrAnnouncement[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selected, setSelected] = useState<HrMessageThread | null>(null);
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);
  const [threadOpen, setThreadOpen] = useState(false);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [threadForm, setThreadForm] = useState({ employeeId: '', subject: '', body: '' });
  const [announceForm, setAnnounceForm] = useState({ title: '', body: '', requiresAck: true });

  const orgId = session?.user?.organizationId;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const emp = await listEmployees({ organizationId: orgId });
      setEmployees(emp.data || []);
      try {
        const [t, a] = await Promise.all([
          listHrMessageThreads({ organizationId: orgId, limit: 200 }),
          listHrAnnouncements({ organizationId: orgId, limit: 100 }).catch(() => ({ data: [] as HrAnnouncement[] })),
        ]);
        setThreads(t.data || []);
        setAnnouncements(a.data || []);
        setApiMissing(false);
      } catch (err) {
        if (isApiMissing(err)) {
          setApiMissing(true);
          setThreads([]);
          setAnnouncements([]);
        } else {
          toast.error(hrApiError(err, 'Failed to load messages'));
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

  async function openThread(row: HrMessageThread) {
    try {
      const res = await getHrMessageThread(row.id);
      setSelected(res.data || row);
    } catch (err) {
      if (isApiMissing(err)) {
        setSelected(row);
      } else {
        toast.error(hrApiError(err, 'Failed to open thread'));
      }
    }
  }

  async function onCreateThread(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await createHrMessageThread({
        organizationId: orgId,
        employeeId: threadForm.employeeId || undefined,
        subject: threadForm.subject,
        body: threadForm.body,
      });
      toast.success('Thread created');
      setThreadOpen(false);
      setThreadForm({ employeeId: '', subject: '', body: '' });
      void load();
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Messages API not live yet' : hrApiError(err, 'Create failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onAnnounce(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await createHrAnnouncement({
        organizationId: orgId,
        title: announceForm.title,
        body: announceForm.body,
        requiresAck: announceForm.requiresAck,
      });
      toast.success('Announcement posted');
      setAnnounceOpen(false);
      setAnnounceForm({ title: '', body: '', requiresAck: true });
      setView('announcements');
      void load();
    } catch (err) {
      toast.error(isApiMissing(err) ? 'Announcements API not live yet' : hrApiError(err, 'Post failed'));
    } finally {
      setSaving(false);
    }
  }

  async function onReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !reply.trim()) return;
    setSaving(true);
    try {
      await postHrMessage(selected.id, { body: reply.trim() });
      toast.success('Message sent');
      setReply('');
      await openThread(selected);
      void load();
    } catch (err) {
      toast.error(hrApiError(err, 'Send failed'));
    } finally {
      setSaving(false);
    }
  }

  const threadColumns = useMemo<ColumnDef<HrMessageThread>[]>(() => [
    {
      id: 'subject',
      accessorFn: (r) => r.subject || r.lastBody || '—',
      header: 'Subject',
      cell: ({ row }) => (
        <button type="button" className="text-left font-medium text-[#D4A017] hover:underline" onClick={() => void openThread(row.original)}>
          {row.original.subject || 'Untitled thread'}
        </button>
      ),
    },
    {
      id: 'employee',
      header: 'Employee',
      cell: ({ row }) =>
        row.original.employeeId ? (
          <Link href={`/hr/employees/${row.original.employeeId}`} className="hover:underline">
            {employeeName(row.original.employee) || 'Employee'}
          </Link>
        ) : (
          <span className="text-muted-foreground">Broadcast</span>
        ),
    },
    {
      id: 'ack',
      header: 'Ack',
      cell: ({ row }) =>
        row.original.requiresAck ? (
          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusBadgeClass(row.original.acknowledgedAt ? 'acked' : 'pending')}`}>
            {row.original.acknowledgedAt ? 'Acknowledged' : 'Awaiting ack'}
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'updated',
      header: 'Last activity',
      accessorFn: (r) => r.lastMessageAt || r.createdAt || '',
      cell: ({ getValue }) => formatDateTime(getValue() as string),
    },
  ], []);

  const announceColumns = useMemo<ColumnDef<HrAnnouncement>[]>(() => [
    { accessorKey: 'title', header: 'Title' },
    {
      id: 'ack',
      header: 'Requires ack',
      cell: ({ row }) => (row.original.requiresAck ? (
        <span className="inline-flex items-center gap-1 text-xs text-amber-700"><CheckCircle2 size={12} /> Yes</span>
      ) : 'No'),
    },
    {
      id: 'created',
      header: 'Posted',
      accessorFn: (r) => r.createdAt || '',
      cell: ({ getValue }) => formatDateTime(getValue() as string),
    },
  ], []);

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Messages" />
        <main className="p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                <MessageSquare size={22} className="text-[#D4A017]" /> Staff inbox
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">Threads with employees and org-wide announcements</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setView('threads')} className={`h-10 px-4 rounded-xl text-sm font-medium ${view === 'threads' ? 'bg-[#D4A017]/15 ring-1 ring-[#D4A017]/30' : 'bg-muted'}`}>Threads</button>
              <button type="button" onClick={() => setView('announcements')} className={`h-10 px-4 rounded-xl text-sm font-medium ${view === 'announcements' ? 'bg-[#D4A017]/15 ring-1 ring-[#D4A017]/30' : 'bg-muted'}`}>Announcements</button>
              <button type="button" onClick={() => setAnnounceOpen(true)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-border bg-card text-sm font-medium">
                <Megaphone size={14} /> Announce
              </button>
              <button type="button" onClick={() => setThreadOpen(true)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium shadow-lg shadow-[#D4A017]/20">
                <Plus size={14} /> New thread
              </button>
            </div>
          </div>

          {apiMissing && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-amber-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div className="text-sm">
                <div className="font-semibold">Messages API not deployed yet</div>
                <div className="text-xs mt-0.5 opacity-80">Expecting <code className="font-mono">/api/hr/messages/threads</code> and <code className="font-mono">/api/hr/announcements</code>.</div>
              </div>
            </div>
          )}

          {loading ? (
            <div className="text-muted-foreground">Loading…</div>
          ) : view === 'threads' ? (
            <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
              <RichDataTable columns={threadColumns} data={threads} searchPlaceholder="Search threads…" />
              <div className="glass-panel rounded-2xl border border-border/50 p-4 min-h-[320px] flex flex-col">
                {!selected ? (
                  <div className="m-auto text-sm text-muted-foreground text-center">Select a thread to read and reply</div>
                ) : (
                  <>
                    <div className="mb-3">
                      <div className="font-semibold">{selected.subject || 'Thread'}</div>
                      <div className="text-xs text-muted-foreground">{employeeName(selected.employee) || 'Staff thread'}</div>
                    </div>
                    <div className="flex-1 space-y-3 overflow-y-auto max-h-[420px] pr-1">
                      {(selected.messages || []).length === 0 && (
                        <div className="text-sm text-muted-foreground">{selected.lastBody || 'No messages loaded yet.'}</div>
                      )}
                      {(selected.messages || []).map((m) => (
                        <div key={m.id} className="rounded-xl bg-muted/40 border border-border/40 px-3 py-2 text-sm">
                          <div className="text-[11px] text-muted-foreground mb-1">{formatDateTime(m.createdAt)}</div>
                          <div className="whitespace-pre-wrap">{m.body}</div>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={onReply} className="mt-3 flex gap-2">
                      <input className={hrInputClass} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" />
                      <button type="submit" disabled={saving || !reply.trim()} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-[#D4A017] text-white text-sm font-medium disabled:opacity-50">
                        <Send size={14} /> Send
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          ) : (
            <RichDataTable columns={announceColumns} data={announcements} searchPlaceholder="Search announcements…" />
          )}
        </main>
      </div>

      <HrModal open={threadOpen} onClose={() => setThreadOpen(false)} title="New message thread" icon={MessageSquare}>
        <form onSubmit={onCreateThread} className="space-y-4">
          <HrField label="Employee (optional)">
            <select className={hrInputClass} value={threadForm.employeeId} onChange={(e) => setThreadForm({ ...threadForm, employeeId: e.target.value })}>
              <option value="">Org / general</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{employeeName(e)}</option>)}
            </select>
          </HrField>
          <HrField label="Subject">
            <input className={hrInputClass} required value={threadForm.subject} onChange={(e) => setThreadForm({ ...threadForm, subject: e.target.value })} />
          </HrField>
          <HrField label="Message">
            <textarea className={hrTextareaClass} required value={threadForm.body} onChange={(e) => setThreadForm({ ...threadForm, body: e.target.value })} />
          </HrField>
          <HrModalActions onCancel={() => setThreadOpen(false)} submitLabel="Create" submitting={saving} />
        </form>
      </HrModal>

      <HrModal open={announceOpen} onClose={() => setAnnounceOpen(false)} title="Compose announcement" icon={Megaphone}>
        <form onSubmit={onAnnounce} className="space-y-4">
          <HrField label="Title">
            <input className={hrInputClass} required value={announceForm.title} onChange={(e) => setAnnounceForm({ ...announceForm, title: e.target.value })} />
          </HrField>
          <HrField label="Body">
            <textarea className={hrTextareaClass} required value={announceForm.body} onChange={(e) => setAnnounceForm({ ...announceForm, body: e.target.value })} />
          </HrField>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={announceForm.requiresAck} onChange={(e) => setAnnounceForm({ ...announceForm, requiresAck: e.target.checked })} />
            Requires employee acknowledgement
          </label>
          <HrModalActions onCancel={() => setAnnounceOpen(false)} submitLabel="Post" submitting={saving} />
        </form>
      </HrModal>
    </div>
  );
}
