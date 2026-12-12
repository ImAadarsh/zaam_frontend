'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  getPmTask, updatePmTask, addPmSubtask, updatePmSubtask, removePmSubtask,
  addPmComment, removePmComment, addPmAttachment, removePmAttachment,
  startPmTaskTimer, stopPmTaskTimer, updatePmTimeLog, removePmTimeLog,
  uploadFileToStorage
} from '@/lib/api';
import {
  formatDate, formatDateTime, formatDuration, pmApiError, statusBadgeClass,
  TASK_PRIORITIES, TASK_STATUSES, userLabel
} from '@/lib/pm-utils';
import { toast } from 'sonner';
import {
  CheckCircle2, Circle, Clock, ExternalLink, FileText, ListChecks,
  MessageSquare, Paperclip, Pause, Play, Plus, Trash2, Upload, X, Pencil
} from 'lucide-react';
import { PmModal, pmInputClass, pmTextareaClass } from './pm-modal';

type Props = {
  taskId: string | null;
  users: any[];
  canWrite: boolean;
  onClose: () => void;
  onUpdated?: () => void;
};

export function TaskDetailModal({ taskId, users, canWrite, onClose, onUpdated }: Props) {
  const [task, setTask] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'overview' | 'subtasks' | 'comments' | 'attachments' | 'timelogs'>('overview');

  // Subtasks
  const [newSubtask, setNewSubtask] = useState('');
  // Comments
  const [commentBody, setCommentBody] = useState('');
  const [commentType, setCommentType] = useState<'comment' | 'update'>('comment');
  // Attachments
  const [uploading, setUploading] = useState(false);
  // Timer
  const [workNote, setWorkNote] = useState('');
  const [timerBusy, setTimerBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  // Manager time log edit
  const [editingLog, setEditingLog] = useState<any>(null);
  const [logMinutes, setLogMinutes] = useState('');
  const [logDesc, setLogDesc] = useState('');

  const load = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const res = await getPmTask(taskId);
      setTask(res.data);
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to load task details'));
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (taskId) {
      setTab('overview');
      void load();
    } else {
      setTask(null);
    }
  }, [taskId, load]);

  const activeOnThisTask = task?.activeTimer && String(task.activeTimer.taskId) === String(task.id)
    ? task.activeTimer
    : null;
  const activeOnOtherTask = task?.activeTimer && String(task.activeTimer.taskId) !== String(task.id)
    ? task.activeTimer
    : null;

  useEffect(() => {
    if (!task?.activeTimer) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [task?.activeTimer]);

  if (!taskId) return null;

  const elapsedSeconds = activeOnThisTask
    ? Math.max(0, Math.floor((nowMs - new Date(activeOnThisTask.startedAt).getTime()) / 1000))
    : 0;

  async function patchField(patch: Record<string, any>) {
    if (!task) return;
    try {
      await updatePmTask(task.id, patch);
      await load();
      onUpdated?.();
      toast.success('Task updated');
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to update task'));
    }
  }

  async function handleStartTimer() {
    if (!task) return;
    setTimerBusy(true);
    try {
      const res = await startPmTaskTimer(task.id, workNote || undefined);
      setNowMs(Date.now());
      if (res?.data) {
        setTask((prev: any) => (prev ? { ...prev, activeTimer: res.data } : prev));
      }
      toast.success('Timer started');
      await load();
      onUpdated?.();
    } catch (err) {
      toast.error(pmApiError(err, 'Could not start timer'));
    } finally {
      setTimerBusy(false);
    }
  }

  async function handleStopTimer() {
    if (!task) return;
    setTimerBusy(true);
    try {
      await stopPmTaskTimer(task.id, workNote.trim() || undefined);
      setWorkNote('');
      setTask((prev: any) => (prev ? { ...prev, activeTimer: null } : prev));
      toast.success('Time logged');
      await load();
      onUpdated?.();
    } catch (err) {
      toast.error(pmApiError(err, 'Could not stop timer'));
    } finally {
      setTimerBusy(false);
    }
  }

  async function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !newSubtask.trim()) return;
    try {
      await addPmSubtask(task.id, { title: newSubtask.trim() });
      setNewSubtask('');
      await load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to add subtask'));
    }
  }

  async function handleToggleSubtask(sub: any) {
    if (!task) return;
    try {
      await updatePmSubtask(task.id, sub.id, { isCompleted: !sub.isCompleted });
      await load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to update subtask'));
    }
  }

  async function handleDeleteSubtask(subId: string) {
    if (!task) return;
    try {
      await removePmSubtask(task.id, subId);
      await load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to delete subtask'));
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !commentBody.trim()) return;
    try {
      await addPmComment(task.id, { body: commentBody.trim(), type: commentType });
      setCommentBody('');
      await load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to post comment'));
    }
  }

  async function handleUploadFiles(files: FileList | null) {
    if (!task || !files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const up = await uploadFileToStorage(file, 'pm-tasks');
        await addPmAttachment(task.id, {
          fileName: file.name,
          fileUrl: up.url,
          fileType: file.type || null,
          fileSize: file.size || null
        });
      }
      toast.success('Attachment(s) uploaded');
      await load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to upload file'));
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveLogEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLog) return;
    const mins = Number(logMinutes);
    if (Number.isNaN(mins) || mins < 0) {
      toast.error('Enter valid duration in minutes');
      return;
    }
    try {
      await updatePmTimeLog(editingLog.id, {
        durationSeconds: Math.round(mins * 60),
        description: logDesc.trim() || null
      });
      setEditingLog(null);
      toast.success('Time entry corrected');
      await load();
      onUpdated?.();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to update time entry'));
    }
  }

  const canEdit = canWrite && (task?.canEditTask ?? true);
  const canContribute = true;
  const canManage = task?.canManageProject ?? false;
  const subtasks = task?.subtasks || [];
  const completedSubtasks = subtasks.filter((s: any) => s.isCompleted).length;

  return (
    <PmModal open={!!taskId} onClose={onClose} title={task?.title || 'Task Details'} wide>
      {loading && !task ? (
        <div className="py-12 text-center text-sm text-muted-foreground">Loading task...</div>
      ) : task ? (
        <div className="space-y-4">
          {/* Top Metadata & Time Tracker Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-muted-foreground">{task.project?.name || `Project #${task.projectId}`}</span>
              <span>•</span>
              <span className={`px-2 py-0.5 rounded-full border capitalize ${statusBadgeClass(task.status)}`}>
                {TASK_STATUSES.find((s) => s.value === task.status)?.label || task.status}
              </span>
              <span className="px-2 py-0.5 rounded-full border border-border bg-background">
                Est: <span className="font-semibold">{Number(task.estimateHours || 0)}h</span> / Actual:{' '}
                <span className="font-semibold text-zaam-500">{Number(task.loggedHours || 0).toFixed(2)}h</span>
              </span>
              <span className="px-2 py-0.5 rounded-full border border-border bg-background capitalize">
                {task.visibility === 'assigned_only' ? 'Assigned Only' : 'Project Team'}
              </span>
            </div>

            {canContribute && (
              <div className="flex items-center gap-2">
                {activeOnThisTask ? (
                  <>
                    <span className="font-mono text-sm font-semibold text-emerald-500 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      {formatDuration(elapsedSeconds)}
                    </span>
                    <input
                      className="h-8 rounded-md border border-border bg-background px-2 text-xs w-44"
                      placeholder="What did you work on?"
                      value={workNote}
                      onChange={(e) => setWorkNote(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={timerBusy}
                      onClick={handleStopTimer}
                      className="btn btn-sm bg-rose-600 text-white hover:bg-rose-700 flex items-center gap-1"
                    >
                      <Pause size={14} /> Stop
                    </button>
                  </>
                ) : activeOnOtherTask ? (
                  <span className="text-xs text-amber-500 flex items-center gap-1">
                    <Clock size={14} /> Timer running on: {activeOnOtherTask.task?.title || `#${activeOnOtherTask.taskId}`}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={timerBusy}
                    onClick={handleStartTimer}
                    className="btn btn-sm bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1"
                  >
                    <Play size={14} /> Start Timer
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-1 border-b border-border pb-2">
            {[
              { id: 'overview', label: 'Overview' },
              { id: 'subtasks', label: `Subtasks (${completedSubtasks}/${subtasks.length})` },
              { id: 'comments', label: `Comments (${task.comments?.length || 0})` },
              { id: 'attachments', label: `Attachments (${task.attachments?.length || 0})` },
              { id: 'timelogs', label: `Time Logs (${task.timeLogs?.length || 0})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {tab === 'overview' && (
            <div className="space-y-4">
              {task.description && (
                <div className="rounded-lg border border-border p-3 text-sm whitespace-pre-wrap bg-background">
                  {task.description}
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Status</div>
                  <select
                    className={pmInputClass}
                    disabled={!canEdit && !(task?.canEditTask)}
                    value={task.status}
                    onChange={(e) => patchField({ status: e.target.value })}
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Priority</div>
                  <select
                    className={pmInputClass}
                    disabled={!canEdit}
                    value={task.priority}
                    onChange={(e) => patchField({ priority: e.target.value })}
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Assignee</div>
                  <select
                    className={pmInputClass}
                    disabled={!canEdit}
                    value={task.assigneeUserId || ''}
                    onChange={(e) => patchField({ assigneeUserId: e.target.value || null })}
                  >
                    <option value="">Unassigned</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{userLabel(u)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Due Date</div>
                  <input
                    type="date"
                    className={pmInputClass}
                    disabled={!canEdit}
                    value={task.dueDate ? String(task.dueDate).slice(0, 10) : ''}
                    onChange={(e) => patchField({ dueDate: e.target.value || null })}
                  />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Estimated Hours</div>
                  <input
                    type="number"
                    step="0.25"
                    className={pmInputClass}
                    disabled={!canEdit}
                    defaultValue={task.estimateHours ?? 0}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v) && v !== Number(task.estimateHours)) patchField({ estimateHours: v });
                    }}
                  />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Visibility</div>
                  <select
                    className={pmInputClass}
                    disabled={!canManage && !canEdit}
                    value={task.visibility || 'project_team'}
                    onChange={(e) => patchField({ visibility: e.target.value })}
                  >
                    <option value="project_team">Concerned Project Team</option>
                    <option value="assigned_only">Assigned Employee Only</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {tab === 'subtasks' && (
            <div className="space-y-3">
              {canContribute && (
                <form onSubmit={handleAddSubtask} className="flex gap-2">
                  <input
                    className={pmInputClass}
                    placeholder="Add a subtask..."
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary shrink-0 flex items-center gap-1">
                    <Plus size={16} /> Add
                  </button>
                </form>
              )}
              {subtasks.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No subtasks yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {subtasks.map((s: any) => (
                    <div key={s.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <button
                        type="button"
                        disabled={!canContribute}
                        onClick={() => handleToggleSubtask(s)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        {s.isCompleted ? (
                          <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
                        ) : (
                          <Circle size={18} className="text-muted-foreground shrink-0" />
                        )}
                        <span className={`text-sm truncate ${s.isCompleted ? 'line-through text-muted-foreground' : ''}`}>
                          {s.title}
                        </span>
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSubtask(s.id)}
                          className="text-muted-foreground hover:text-rose-500 p-1"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'comments' && (
            <div className="space-y-3">
              {canContribute && (
                <form onSubmit={handleAddComment} className="space-y-2">
                  <textarea
                    className={pmTextareaClass}
                    rows={2}
                    placeholder="Write a comment or progress update..."
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                  />
                  <div className="flex items-center justify-between">
                    <select
                      className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                      value={commentType}
                      onChange={(e) => setCommentType(e.target.value as any)}
                    >
                      <option value="comment">Comment</option>
                      <option value="update">Status Update</option>
                    </select>
                    <button type="submit" className="btn btn-primary btn-sm flex items-center gap-1">
                      <MessageSquare size={14} /> Post
                    </button>
                  </div>
                </form>
              )}
              {(task.comments || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No comments or updates yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {(task.comments || []).map((c: any) => (
                    <div key={c.id} className="rounded-lg border border-border p-3 text-sm bg-muted/10">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs">{userLabel(c.user)}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted uppercase">{c.type}</span>
                          <span className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</span>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={async () => { await removePmComment(task.id, c.id); await load(); }}
                            className="text-muted-foreground hover:text-rose-500"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <div className="whitespace-pre-wrap">{c.body}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'attachments' && (
            <div className="space-y-3">
              {canContribute && (
                <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border p-4 cursor-pointer hover:bg-muted/30 text-sm">
                  <Upload size={16} />
                  <span>{uploading ? 'Uploading...' : 'Click to attach files or documents'}</span>
                  <input
                    type="file"
                    multiple
                    disabled={uploading}
                    className="hidden"
                    onChange={(e) => handleUploadFiles(e.target.files)}
                  />
                </label>
              )}
              {(task.attachments || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No attachments yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {(task.attachments || []).map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText size={16} className="text-zaam-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium truncate">{a.fileName}</div>
                          <div className="text-xs text-muted-foreground">
                            {a.uploadedBy ? `By ${userLabel(a.uploadedBy)} · ` : ''}{formatDateTime(a.createdAt)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={a.fileUrl?.startsWith('/') ? `${process.env.NEXT_PUBLIC_API_BASE || ''}${a.fileUrl}` : a.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-primary hover:underline flex items-center gap-1"
                        >
                          Open <ExternalLink size={12} />
                        </a>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={async () => { await removePmAttachment(task.id, a.id); await load(); }}
                            className="text-muted-foreground hover:text-rose-500 p-1"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'timelogs' && (
            <div className="space-y-3">
              {editingLog && (
                <form onSubmit={handleSaveLogEdit} className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Correct Time Entry for {userLabel(editingLog.user)}</span>
                    <button type="button" onClick={() => setEditingLog(null)}><X size={14} /></button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs text-muted-foreground">Duration (minutes)</label>
                      <input
                        type="number"
                        min={0}
                        className={pmInputClass}
                        value={logMinutes}
                        onChange={(e) => setLogMinutes(e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-muted-foreground">Work Description</label>
                      <input
                        className={pmInputClass}
                        value={logDesc}
                        onChange={(e) => setLogDesc(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" className="btn btn-primary btn-sm">Save Correction</button>
                  </div>
                </form>
              )}

              {(task.timeLogs || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No time entries recorded yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {(task.timeLogs || []).map((l: any) => (
                    <div key={l.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{userLabel(l.user)}</span>
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted">
                            {l.endedAt ? formatDuration(l.durationSeconds) : 'Running...'}
                          </span>
                          {l.isManualAdjustment && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">Adjusted</span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {formatDateTime(l.startedAt)} {l.endedAt ? `→ ${formatDateTime(l.endedAt)}` : ''}
                          {l.description ? ` — "${l.description}"` : ''}
                        </div>
                      </div>
                      {canManage && l.endedAt && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLog(l);
                              setLogMinutes(String(Math.round((Number(l.durationSeconds) || 0) / 60)));
                              setLogDesc(l.description || '');
                            }}
                            className="p-1.5 text-muted-foreground hover:text-primary"
                            title="Review / Correct"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={async () => { await removePmTimeLog(l.id); await load(); onUpdated?.(); }}
                            className="p-1.5 text-muted-foreground hover:text-rose-500"
                            title="Delete"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </PmModal>
  );
}
