'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { canWritePath } from '@/lib/page-access';
import { getPmWorkspace, listUserOptions, startPmTaskTimer, stopPmTaskTimer } from '@/lib/api';
import { formatDate, formatDateTime, formatDuration, pmApiError, statusBadgeClass, TASK_STATUSES } from '@/lib/pm-utils';
import { toast } from 'sonner';
import { AlertTriangle, Briefcase, CheckCircle2, Clock, FolderKanban, Pause, Play } from 'lucide-react';
import { TaskDetailModal } from '@/components/pm/task-detail-modal';

type TabKey = 'assigned' | 'in_progress' | 'upcoming' | 'overdue' | 'completed' | 'projects' | 'timelogs';

export default function EmployeeWorkspacePage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const [data, setData] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>('assigned');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [stopNote, setStopNote] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const orgId = session?.user?.organizationId;
  const canWrite = canWritePath('/projects/workspace', session);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const [ws, u] = await Promise.all([
        getPmWorkspace(orgId),
        listUserOptions().catch(() => ({ data: [] }))
      ]);
      setData(ws.data);
      setUsers(u.data || []);
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to load workspace'));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    if (!hydrated) return;
    if (!session?.accessToken) {
      router.replace('/login');
      return;
    }
    void load();
  }, [hydrated, session?.accessToken, router, load]);

  useEffect(() => {
    if (!data?.activeTimer) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [data?.activeTimer]);

  const activeTimer = data?.activeTimer;
  const elapsedSeconds = activeTimer
    ? Math.max(0, Math.floor((nowMs - new Date(activeTimer.startedAt).getTime()) / 1000))
    : 0;

  async function handleStopActive() {
    if (!activeTimer) return;
    try {
      await stopPmTaskTimer(String(activeTimer.taskId), stopNote.trim() || undefined);
      setStopNote('');
      setData((prev: any) => (prev ? { ...prev, activeTimer: null } : prev));
      toast.success('Timer stopped & logged');
      await load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to stop timer'));
    }
  }

  async function handleStart(taskId: string) {
    try {
      await startPmTaskTimer(taskId);
      toast.success('Timer started');
      void load();
    } catch (err) {
      toast.error(pmApiError(err, 'Could not start timer'));
    }
  }

  const taskListByTab: Record<string, any[]> = {
    assigned: data?.assignedTasks || [],
    in_progress: data?.inProgressTasks || [],
    upcoming: data?.upcomingTasks || [],
    overdue: data?.overdueTasks || [],
    completed: data?.completedTasks || [],
  };

  const currentTasks = taskListByTab[tab] || [];

  return (
    <div className="min-h-screen app-surface">
      <div className="flex flex-col min-w-0 app-main">
        <Header title="My Task Workspace" />
        <main className="p-6 md:p-8 space-y-6">
          {activeTimer && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold uppercase">Active Timer</div>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(String(activeTimer.taskId))}
                    className="font-semibold text-sm hover:underline text-left"
                  >
                    {activeTimer.task?.title || `Task #${activeTimer.taskId}`}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-400">
                  {formatDuration(elapsedSeconds)}
                </span>
                <input
                  className="h-8 rounded-md border border-border bg-background px-2.5 text-xs w-48"
                  placeholder="What did you work on?"
                  value={stopNote}
                  onChange={(e) => setStopNote(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleStopActive}
                  className="btn btn-sm bg-rose-600 text-white hover:bg-rose-700 flex items-center gap-1"
                >
                  <Pause size={14} /> Stop
                </button>
              </div>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { key: 'assigned', label: 'Assigned', val: data?.assignedTasks?.length ?? 0, icon: Briefcase, color: 'text-sky-500' },
              { key: 'in_progress', label: 'In Progress', val: data?.inProgressTasks?.length ?? 0, icon: Clock, color: 'text-amber-500' },
              { key: 'upcoming', label: 'Upcoming', val: data?.upcomingTasks?.length ?? 0, icon: Clock, color: 'text-indigo-500' },
              { key: 'overdue', label: 'Overdue', val: data?.overdueTasks?.length ?? 0, icon: AlertTriangle, color: 'text-rose-500' },
              { key: 'completed', label: 'Completed', val: data?.completedTasks?.length ?? 0, icon: CheckCircle2, color: 'text-emerald-500' },
              { key: 'timelogs', label: 'Hours Logged', val: `${Number(data?.totalLoggedHours || 0).toFixed(2)}h`, icon: Clock, color: 'text-zaam-500' },
            ].map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setTab(c.key as TabKey)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    tab === c.key ? 'border-zaam-500 bg-zaam-500/5' : 'border-border bg-background hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{c.label}</span>
                    <Icon size={15} className={c.color} />
                  </div>
                  <div className="text-xl font-bold mt-1">{loading ? '…' : c.val}</div>
                </button>
              );
            })}
          </div>

          {/* Section Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
            {[
              { id: 'assigned', label: 'Assigned Tasks' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'completed', label: 'Completed' },
              { id: 'projects', label: `My Projects (${data?.projects?.length ?? 0})` },
              { id: 'timelogs', label: `Time Log (${data?.timeLogs?.length ?? 0})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as TabKey)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Views */}
          {tab === 'projects' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(data?.projects || []).length === 0 ? (
                <p className="text-sm text-muted-foreground col-span-full py-8 text-center">You are not a member of any projects yet.</p>
              ) : (
                (data?.projects || []).map((p: any) => (
                  <Link
                    key={p.id}
                    href={`/projects/projects/${p.id}`}
                    className="rounded-xl border border-border bg-background p-4 hover:border-zaam-500/60 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold flex items-center gap-2">
                        <FolderKanban size={16} className="text-zaam-500" /> {p.name}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(p.status)}`}>
                        {p.status}
                      </span>
                    </div>
                    {p.description && <p className="text-xs text-muted-foreground line-clamp-2">{p.description}</p>}
                    <div className="text-xs text-muted-foreground">Due: {formatDate(p.dueDate)}</div>
                  </Link>
                ))
              )}
            </div>
          ) : tab === 'timelogs' ? (
            <div className="rounded-xl border border-border bg-background divide-y divide-border">
              {(data?.timeLogs || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No working hours recorded yet.</p>
              ) : (
                (data?.timeLogs || []).map((l: any) => (
                  <div key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(String(l.taskId))}
                        className="font-semibold hover:text-zaam-500 hover:underline text-left"
                      >
                        {l.task?.title || `Task #${l.taskId}`}
                      </button>
                      <div className="text-xs text-muted-foreground">
                        {l.task?.project?.name ? `${l.task.project.name} · ` : ''}
                        {formatDateTime(l.startedAt)} {l.endedAt ? `→ ${formatDateTime(l.endedAt)}` : '(Running)'}
                      </div>
                      {l.description && <div className="text-xs mt-0.5 text-foreground/80">“{l.description}”</div>}
                    </div>
                    <span className="font-mono text-xs px-2.5 py-1 rounded bg-muted shrink-0">
                      {l.endedAt ? formatDuration(l.durationSeconds) : 'Running'}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-background divide-y divide-border">
              {currentTasks.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No tasks in this view.</p>
              ) : (
                currentTasks.map((t: any) => {
                  const isRunningThis = activeTimer && String(activeTimer.taskId) === String(t.id);
                  return (
                    <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/20">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(String(t.id))}
                            className="font-semibold text-sm hover:text-zaam-500 hover:underline text-left"
                          >
                            {t.title}
                          </button>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(t.status)}`}>
                            {TASK_STATUSES.find((s) => s.value === t.status)?.label || t.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(t.priority)}`}>
                            {t.priority}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {t.project?.name || `Project #${t.projectId}`} · Due: {formatDate(t.dueDate)} · Est: {Number(t.estimateHours || 0)}h / Actual: {Number(t.loggedHours || 0).toFixed(2)}h
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!activeTimer && t.status !== 'done' && (
                          <button
                            type="button"
                            onClick={() => handleStart(String(t.id))}
                            className="btn btn-sm bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1"
                          >
                            <Play size={13} /> Start Timer
                          </button>
                        )}
                        {isRunningThis && (
                          <span className="text-xs font-mono font-semibold text-emerald-500">Running</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(String(t.id))}
                          className="btn btn-sm btn-outline"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </main>
      </div>

      <TaskDetailModal
        taskId={selectedTaskId}
        users={users}
        canWrite={canWrite}
        onClose={() => setSelectedTaskId(null)}
        onUpdated={() => void load()}
      />
    </div>
  );
}
