'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { listPmProjects, listPmTimeLogs, listUserOptions, removePmTimeLog, updatePmTimeLog } from '@/lib/api';
import { formatDateTime, formatDuration, pmApiError, userLabel } from '@/lib/pm-utils';
import { toast } from 'sonner';
import { Clock, Pencil, Trash2, X } from 'lucide-react';
import { pmInputClass } from '@/components/pm/pm-modal';

export default function PmTimeLogsPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const [logs, setLogs] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [canManageProjects, setCanManageProjects] = useState(false);
  const [leaderProjectIds, setLeaderProjectIds] = useState<string[]>([]);

  const [editing, setEditing] = useState<any>(null);
  const [minutes, setMinutes] = useState('');
  const [desc, setDesc] = useState('');

  const orgId = session?.user?.organizationId;

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const res = await listPmTimeLogs({
        organizationId: orgId,
        projectId: projectId || undefined,
        userId: userId || undefined,
        limit: 200
      });
      setLogs(res.data || []);
      setCanManageProjects(Boolean(res.meta?.canManageProjects));
      setLeaderProjectIds((res.meta?.leaderProjectIds || []).map(String));
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to load time logs'));
    } finally {
      setLoading(false);
    }
  }, [orgId, projectId, userId]);

  useEffect(() => {
    if (!hydrated) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void load();
  }, [hydrated, session?.accessToken, router, load]);

  useEffect(() => {
    if (!orgId) return;
    void Promise.all([
      listPmProjects({ organizationId: orgId, limit: 200 }),
      listUserOptions()
    ]).then(([p, u]) => {
      setProjects(p.data || []);
      setUsers(u.data || []);
    }).catch(() => undefined);
  }, [orgId]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const mins = Number(minutes);
    if (Number.isNaN(mins) || mins < 0) {
      toast.error('Enter valid minutes');
      return;
    }
    try {
      await updatePmTimeLog(editing.id, {
        durationSeconds: Math.round(mins * 60),
        description: desc.trim() || null
      });
      setEditing(null);
      toast.success('Time entry updated');
      void load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to update time entry'));
    }
  }

  const totalSeconds = logs.reduce((acc, l) => acc + (l.endedAt ? Number(l.durationSeconds || 0) : 0), 0);

  return (
    <div className="min-h-screen app-surface">
      <div className="flex flex-col min-w-0 app-main">
        <Header title="Task Time Logs" />
        <main className="p-6 md:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
              >
                <option value="">All Employees</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{userLabel(u)}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Clock size={16} className="text-zaam-500" />
              <span className="text-muted-foreground">Total Recorded:</span>
              <span className="font-mono font-bold">{formatDuration(totalSeconds)}</span>
            </div>
          </div>

          {editing && (
            <form onSubmit={handleSave} className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Correct Time Entry — {userLabel(editing.user)} ({editing.task?.title})</span>
                <button type="button" onClick={() => setEditing(null)}><X size={16} /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground">Duration (minutes)</label>
                  <input type="number" min={0} className={pmInputClass} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs text-muted-foreground">Work Description</label>
                  <input className={pmInputClass} value={desc} onChange={(e) => setDesc(e.target.value)} />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="btn btn-primary btn-sm">Save Correction</button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-border bg-background overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/30 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3">Employee</th>
                  <th className="text-left px-4 py-3">Project</th>
                  <th className="text-left px-4 py-3">Task</th>
                  <th className="text-left px-4 py-3">Started / Ended</th>
                  <th className="text-left px-4 py-3">Duration</th>
                  <th className="text-left px-4 py-3">Work Note</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Loading time logs...</td></tr>
                ) : logs.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">No time logs found.</td></tr>
                ) : (
                  logs.map((l) => {
                    const canEditEntry = canManageProjects && (leaderProjectIds.length === 0 || leaderProjectIds.includes(String(l.task?.projectId)));
                    return (
                      <tr key={l.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium">{userLabel(l.user)}</td>
                        <td className="px-4 py-3 text-muted-foreground">{l.task?.project?.name || '—'}</td>
                        <td className="px-4 py-3">{l.task?.title || `#${l.taskId}`}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <div>{formatDateTime(l.startedAt)}</div>
                          <div>{l.endedAt ? formatDateTime(l.endedAt) : 'Running...'}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {l.endedAt ? formatDuration(l.durationSeconds) : 'Running'}
                          {l.isManualAdjustment && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">Adjusted</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs max-w-xs truncate">{l.description || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          {canEditEntry && l.endedAt && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditing(l);
                                  setMinutes(String(Math.round((Number(l.durationSeconds) || 0) / 60)));
                                  setDesc(l.description || '');
                                }}
                                className="p-1.5 text-muted-foreground hover:text-primary"
                                title="Correct entry"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await removePmTimeLog(l.id);
                                  toast.success('Deleted');
                                  void load();
                                }}
                                className="p-1.5 text-muted-foreground hover:text-rose-500"
                                title="Delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </main>
      </div>
    </div>
  );
}
