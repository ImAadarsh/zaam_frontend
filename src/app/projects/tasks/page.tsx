'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/header';
import { RichDataTable } from '@/components/rich-data-table';
import { FilterBar, type FilterField } from '@/components/filter-bar';
import { useSession } from '@/hooks/use-session';
import { canWritePath } from '@/lib/page-access';
import {
  listPmTasks, createPmTask, completePmTask, updatePmTask, addPmTaskDependency,
  listPmProjects, listUserOptions, uploadFileToStorage
} from '@/lib/api';
import {
  formatDate, KANBAN_COLUMNS, pmApiError, statusBadgeClass, TASK_PRIORITIES, TASK_STATUSES, userLabel,
} from '@/lib/pm-utils';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { AlertCircle, CheckSquare, Columns3, FileText, LayoutList, Plus, Trash2, Upload } from 'lucide-react';
import { PmModal, PmField, PmModalActions, pmInputClass, pmTextareaClass } from '@/components/pm/pm-modal';
import { TaskDetailModal } from '@/components/pm/task-detail-modal';
import { SearchableSelect } from '@/components/searchable-select';

export default function PmTasksPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const [items, setItems] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [apiMissing, setApiMissing] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('kanban');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [depModal, setDepModal] = useState<any>(null);
  const [form, setForm] = useState({
    projectId: '',
    title: '',
    description: '',
    assigneeUserId: '',
    status: 'todo',
    visibility: 'project_team' as 'project_team' | 'assigned_only',
    priority: 'medium',
    dueDate: '',
    estimateHours: '0',
    dependsOnTaskId: '',
  });
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [newDraftSubtask, setNewDraftSubtask] = useState('');
  const [draftAttachments, setDraftAttachments] = useState<{ fileName: string; fileUrl: string; fileType?: string; fileSize?: number }[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);

  const orgId = session?.user?.organizationId;
  const canWrite = canWritePath('/projects/tasks', session);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const res = await listPmTasks({
        organizationId: orgId,
        search: search || undefined,
        status: filters.status || undefined,
        projectId: filters.projectId || undefined,
        assigneeUserId: filters.assigneeUserId || undefined,
        priority: filters.priority || undefined,
        limit: 200,
      });
      setItems(res.data || []);
      setApiMissing(false);
    } catch (err: any) {
      if (err?.response?.status === 404) {
        setApiMissing(true);
        setItems([]);
      } else {
        toast.error(pmApiError(err, 'Failed to load tasks'));
      }
    } finally {
      setLoading(false);
    }
  }, [orgId, search, filters]);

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
      listUserOptions(),
    ]).then(([p, u]) => {
      setProjects(p.data || []);
      setUsers(u.data || []);
    }).catch(() => undefined);
  }, [orgId]);

  async function handleDraftUpload(files: FileList | null) {
    if (!files?.length) return;
    setUploadingFiles(true);
    try {
      const uploaded: typeof draftAttachments = [];
      for (const file of Array.from(files)) {
        const res = await uploadFileToStorage(file, 'pm-tasks');
        uploaded.push({ fileName: file.name, fileUrl: res.url, fileType: file.type, fileSize: file.size });
      }
      setDraftAttachments((prev) => [...prev, ...uploaded]);
      toast.success(`${uploaded.length} file(s) attached`);
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to upload attachment'));
    } finally {
      setUploadingFiles(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await createPmTask({
        organizationId: orgId,
        projectId: form.projectId,
        title: form.title,
        description: form.description || null,
        assigneeUserId: form.assigneeUserId || null,
        status: form.status,
        visibility: form.visibility,
        priority: form.priority,
        dueDate: form.dueDate || null,
        estimateHours: Number(form.estimateHours) || 0,
        subtasks: draftSubtasks.filter((s) => s.trim()).map((title) => ({ title: title.trim() })),
        attachments: draftAttachments,
      });
      if (form.dependsOnTaskId && created.data?.id) {
        await addPmTaskDependency(created.data.id, { dependsOnTaskId: form.dependsOnTaskId });
      }
      toast.success('Task created');
      setShowCreate(false);
      setForm({ projectId: '', title: '', description: '', assigneeUserId: '', status: 'todo', visibility: 'project_team', priority: 'medium', dueDate: '', estimateHours: '0', dependsOnTaskId: '' });
      setDraftSubtasks([]);
      setDraftAttachments([]);
      void load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to create task'));
    } finally {
      setSaving(false);
    }
  }

  async function handleMoveStatus(taskId: string, nextStatus: string) {
    try {
      await updatePmTask(taskId, { status: nextStatus });
      setItems((prev) => prev.map((t) => (String(t.id) === String(taskId) ? { ...t, status: nextStatus } : t)));
      toast.success(`Moved to ${TASK_STATUSES.find((s) => s.value === nextStatus)?.label || nextStatus}`);
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to move task'));
    }
  }

  async function handleAddDep(e: React.FormEvent) {
    e.preventDefault();
    if (!depModal?.id || !form.dependsOnTaskId) return;
    setSaving(true);
    try {
      await addPmTaskDependency(depModal.id, { dependsOnTaskId: form.dependsOnTaskId });
      toast.success('Dependency added');
      setDepModal(null);
      setForm((f) => ({ ...f, dependsOnTaskId: '' }));
      void load();
    } catch (err) {
      toast.error(pmApiError(err, 'Failed to add dependency'));
    } finally {
      setSaving(false);
    }
  }

  const filterFields = useMemo<FilterField[]>(() => [
    { key: 'status', label: 'Status', type: 'select', options: TASK_STATUSES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'priority', label: 'Priority', type: 'select', options: TASK_PRIORITIES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'projectId', label: 'Project', type: 'select', options: projects.map((p) => ({ value: String(p.id), label: p.name })) },
  ], [projects]);

  const columns = useMemo<ColumnDef<any>[]>(() => [
    {
      accessorKey: 'title',
      header: 'Task',
      cell: (info) => (
        <button
          type="button"
          onClick={() => setSelectedTaskId(String(info.row.original.id))}
          className="font-semibold text-left hover:text-zaam-500 hover:underline"
        >
          {info.getValue() as string}
        </button>
      ),
    },
    {
      id: 'project',
      header: 'Project',
      cell: (info) => {
        const p = info.row.original.project;
        const pid = info.row.original.projectId;
        return p ? (
          <Link href={`/projects/projects/${p.id || pid}`} className="text-zaam-500 hover:underline text-sm">{p.name}</Link>
        ) : pid ? (
          <Link href={`/projects/projects/${pid}`} className="text-zaam-500 hover:underline text-sm">#{pid}</Link>
        ) : '—';
      },
    },
    {
      id: 'assignee',
      header: 'Assignee',
      cell: (info) => userLabel(info.row.original.assignee),
    },
    {
      accessorKey: 'priority',
      header: 'Priority',
      cell: (i) => (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(i.getValue() as string)}`}>
          {String(i.getValue() || '')}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: (i) => (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(i.getValue() as string)}`}>
          {TASK_STATUSES.find((s) => s.value === i.getValue())?.label || String(i.getValue() || '').replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      id: 'hours',
      header: 'Est / Actual',
      cell: (info) => {
        const est = Number(info.row.original.estimateHours || 0);
        const act = Number(info.row.original.loggedHours || 0);
        return <span className="text-xs font-mono">{est}h / {act.toFixed(1)}h</span>;
      },
    },
    {
      accessorKey: 'dueDate',
      header: 'Due',
      cell: (i) => formatDate(i.getValue() as string),
    },
    {
      id: 'actions',
      header: '',
      cell: (info) => {
        const t = info.row.original;
        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => setSelectedTaskId(String(t.id))}
            >
              Open
            </button>
            {canWrite && (
              <>
                <button
                  type="button"
                  className="text-xs text-zaam-500 hover:underline"
                  onClick={() => { setDepModal(t); setForm((f) => ({ ...f, dependsOnTaskId: '' })); }}
                >
                  Dep
                </button>
                {t.status !== 'done' && (
                  <button
                    type="button"
                    className="text-xs text-emerald-600 hover:underline"
                    onClick={async () => {
                      try {
                        await completePmTask(t.id);
                        toast.success('Completed');
                        void load();
                      } catch (err) {
                        toast.error(pmApiError(err));
                      }
                    }}
                  >
                    Complete
                  </button>
                )}
              </>
            )}
          </div>
        );
      },
    },
  ], [load, canWrite]);

  return (
    <div className="min-h-screen app-surface">
      <div className="flex flex-col min-w-0 app-main">
        <Header title="Tasks" actions={canWrite ? [{ label: 'Create Task', onClick: () => setShowCreate(true), icon: <Plus size={18} /> }] : []} />
        <main className="p-6 md:p-8 space-y-5">
          {apiMissing && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-amber-700 dark:text-amber-400 text-sm">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">Tasks API not ready</div>
                <div className="text-xs mt-0.5 opacity-80">Waiting on <code className="font-mono">GET /api/pm/tasks</code>.</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[260px]">
              <FilterBar
                fields={filterFields}
                values={filters}
                onChange={setFilters}
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder="Search tasks…"
                stats={[{ label: 'Tasks', value: loading ? '…' : String(items.length) }]}
                loading={loading}
              />
            </div>
            <div className="flex items-center rounded-xl border border-border bg-background p-1 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  viewMode === 'kanban' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Columns3 size={14} /> Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  viewMode === 'table' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LayoutList size={14} /> Table
              </button>
            </div>
          </div>

          {!loading && items.length === 0 && !apiMissing ? (
            <div className="glass-panel rounded-2xl border border-border/50 p-12 text-center text-muted-foreground">
              <CheckSquare className="mx-auto mb-3 opacity-40" size={32} />
              <p className="font-medium text-foreground">No tasks yet</p>
              <p className="text-sm mt-1">Assign work with status, priority, subtasks, attachments, and time tracking.</p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zaam-500 text-white text-sm font-medium hover:bg-zaam-600"
                >
                  <Plus size={16} /> Create Task
                </button>
              )}
            </div>
          ) : viewMode === 'kanban' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
              {KANBAN_COLUMNS.map((col) => {
                const colTasks = items.filter((t) => t.status === col.value);
                return (
                  <div
                    key={col.value}
                    onDragOver={(e) => { if (canWrite) e.preventDefault(); }}
                    onDrop={() => {
                      if (canWrite && dragTaskId) {
                        void handleMoveStatus(dragTaskId, col.value);
                        setDragTaskId(null);
                      }
                    }}
                    className={`rounded-xl border border-border border-t-4 ${col.accent} bg-muted/20 p-3 min-h-[380px] space-y-2.5`}
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="font-semibold text-sm">{col.label}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-background border border-border font-mono">
                        {colTasks.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {colTasks.map((t) => (
                        <div
                          key={t.id}
                          draggable={canWrite}
                          onDragStart={() => setDragTaskId(String(t.id))}
                          onClick={() => setSelectedTaskId(String(t.id))}
                          className="rounded-lg border border-border bg-background p-3 shadow-sm hover:border-zaam-500/60 cursor-pointer transition-colors space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-medium text-sm leading-snug">{t.title}</div>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border shrink-0 ${statusBadgeClass(t.priority)}`}>
                              {t.priority}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {t.project?.name || `Project #${t.projectId}`}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                            <span className="truncate max-w-[110px]">{userLabel(t.assignee)}</span>
                            <span className="font-mono">
                              {Number(t.estimateHours || 0)}h / {Number(t.loggedHours || 0).toFixed(1)}h
                            </span>
                          </div>
                          {t.dueDate && (
                            <div className="text-[11px] text-muted-foreground">Due: {formatDate(t.dueDate)}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <RichDataTable columns={columns} data={items} hideSearch />
          )}
        </main>
      </div>

      <PmModal open={showCreate} onClose={() => setShowCreate(false)} title="Create Task" icon={CheckSquare} wide>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PmField label="Project">
              <SearchableSelect value={(form.projectId) == null ? '' : String(form.projectId)} onChange={(v: string) => setForm({ ...form, projectId: v })} options={projects.map((p) => ({ value: String(p.id), label: `${p.name}` }))} emptyLabel={"Select project"} required />
            </PmField>
            <PmField label="Visibility">
              <select className={pmInputClass} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value as any })}>
                <option value="project_team">Concerned Project Team</option>
                <option value="assigned_only">Assigned Employee Only</option>
              </select>
            </PmField>
          </div>
          <PmField label="Title">
            <input required className={pmInputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </PmField>
          <PmField label="Description">
            <textarea className={pmTextareaClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </PmField>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <PmField label="Status">
              <select className={pmInputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {TASK_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </PmField>
            <PmField label="Priority">
              <select className={pmInputClass} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {TASK_PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </PmField>
            <PmField label="Est. Hours">
              <input type="number" step="0.25" min="0" className={pmInputClass} value={form.estimateHours} onChange={(e) => setForm({ ...form, estimateHours: e.target.value })} />
            </PmField>
            <PmField label="Due date">
              <input type="date" className={pmInputClass} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </PmField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PmField label="Assignee">
              <SearchableSelect value={(form.assigneeUserId) == null ? '' : String(form.assigneeUserId)} onChange={(v: string) => setForm({ ...form, assigneeUserId: v })} options={users.map((u) => ({ value: String(u.id), label: `${userLabel(u)}` }))} emptyLabel={"Unassigned"} />
            </PmField>
            <PmField label="Depends on" hint="Optional">
              <SearchableSelect value={(form.dependsOnTaskId) == null ? '' : String(form.dependsOnTaskId)} onChange={(v: string) => setForm({ ...form, dependsOnTaskId: v })} options={items.filter((t) => String(t.projectId) === String(form.projectId)).map((t) => ({ value: String(t.id), label: `${t.title}` }))} emptyLabel={"None"} />
            </PmField>
          </div>

          {/* Subtasks while creating */}
          <PmField label="Subtasks (optional)">
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  className={pmInputClass}
                  placeholder="Add subtask title..."
                  value={newDraftSubtask}
                  onChange={(e) => setNewDraftSubtask(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (newDraftSubtask.trim()) {
                        setDraftSubtasks((p) => [...p, newDraftSubtask.trim()]);
                        setNewDraftSubtask('');
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-outline shrink-0"
                  onClick={() => {
                    if (newDraftSubtask.trim()) {
                      setDraftSubtasks((p) => [...p, newDraftSubtask.trim()]);
                      setNewDraftSubtask('');
                    }
                  }}
                >
                  Add
                </button>
              </div>
              {draftSubtasks.length > 0 && (
                <div className="space-y-1">
                  {draftSubtasks.map((st, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs bg-muted/40 px-2.5 py-1.5 rounded">
                      <span>{st}</span>
                      <button type="button" onClick={() => setDraftSubtasks((p) => p.filter((_, i) => i !== idx))} className="text-rose-500">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </PmField>

          {/* Attachments while creating */}
          <PmField label="Attachments & Documents (optional)">
            <div className="space-y-2">
              <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border p-3 cursor-pointer hover:bg-muted/30 text-xs">
                <Upload size={14} />
                <span>{uploadingFiles ? 'Uploading...' : 'Attach files or documents'}</span>
                <input type="file" multiple disabled={uploadingFiles} className="hidden" onChange={(e) => handleDraftUpload(e.target.files)} />
              </label>
              {draftAttachments.length > 0 && (
                <div className="space-y-1">
                  {draftAttachments.map((a, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs bg-muted/40 px-2.5 py-1.5 rounded">
                      <span className="flex items-center gap-1.5 truncate"><FileText size={13} /> {a.fileName}</span>
                      <button type="button" onClick={() => setDraftAttachments((p) => p.filter((_, i) => i !== idx))} className="text-rose-500">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </PmField>

          <PmModalActions onCancel={() => setShowCreate(false)} submitLabel="Create Task" submitting={saving || uploadingFiles} />
        </form>
      </PmModal>

      <PmModal open={!!depModal} onClose={() => setDepModal(null)} title={`Dependency · ${depModal?.title || ''}`} icon={CheckSquare}>
        <form onSubmit={handleAddDep} className="space-y-4">
          <PmField label="This task depends on">
            <SearchableSelect value={(form.dependsOnTaskId) == null ? '' : String(form.dependsOnTaskId)} onChange={(v: string) => setForm({ ...form, dependsOnTaskId: v })} options={items.filter((t) => t.id !== depModal?.id && String(t.projectId) === String(depModal?.projectId)).map((t) => ({ value: String(t.id), label: `${t.title}` }))} emptyLabel={"Select task"} required />
          </PmField>
          <PmModalActions onCancel={() => setDepModal(null)} submitLabel="Add dependency" submitting={saving} />
        </form>
      </PmModal>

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
