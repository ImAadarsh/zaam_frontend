'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { useSession } from '@/hooks/use-session';
import { useRoleCheck } from '@/hooks/use-role-check';
import { getHrPayrollProvider, updateHrPayrollProvider } from '@/lib/api';
import { hrApiError, isApiMissing } from '@/lib/hr-utils';
import { hrInputClass, hrTextareaClass } from '@/components/hr/hr-modal';
import { toast } from 'sonner';
import { AlertTriangle, Save, Settings } from 'lucide-react';
import Link from 'next/link';

export default function PayrollProviderSettingsPage() {
  const router = useRouter();
  const { session, hydrated } = useSession();
  const { hasAccess } = useRoleCheck(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN', 'FINANCE']);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [apiMissing, setApiMissing] = useState(false);
  const [meta, setMeta] = useState<any>(null);
  const [form, setForm] = useState({
    providerKey: 'manual' as 'stub' | 'manual' | 'generic_http',
    displayName: 'Manual / illustrative',
    enabled: false,
    useEnvCredentials: true,
    notes: '',
    apiUrl: '',
    apiKey: '',
    clearCredentials: false,
  });

  const orgId = session?.user?.organizationId;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getHrPayrollProvider({ organizationId: orgId });
      const d = res.data || {};
      setMeta(d);
      setForm({
        providerKey: d.providerKey || 'manual',
        displayName: d.displayName || 'Manual / illustrative',
        enabled: Boolean(d.enabled),
        useEnvCredentials: d.useEnvCredentials !== false,
        notes: d.notes || '',
        apiUrl: '',
        apiKey: '',
        clearCredentials: false,
      });
      setApiMissing(false);
    } catch (err) {
      if (isApiMissing(err)) setApiMissing(true);
      else toast.error(hrApiError(err, 'Failed to load payroll provider'));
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

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        organizationId: orgId,
        providerKey: form.providerKey,
        displayName: form.displayName,
        enabled: form.enabled,
        useEnvCredentials: form.useEnvCredentials,
        notes: form.notes || null,
      };
      if (form.clearCredentials) payload.clearCredentials = true;
      if (form.apiUrl || form.apiKey) {
        payload.credentials = {
          url: form.apiUrl || undefined,
          apiKey: form.apiKey || undefined,
        };
        payload.useEnvCredentials = false;
      }
      const res = await updateHrPayrollProvider(payload);
      setMeta(res.data);
      toast.success('Payroll provider settings saved');
      setForm((f) => ({ ...f, apiUrl: '', apiKey: '', clearCredentials: false }));
    } catch (err) {
      toast.error(hrApiError(err, 'Save failed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen app-surface">
      <Sidebar />
      <div className="flex flex-col min-w-0 lg:ml-[280px]">
        <Header title="HR · Payroll provider" />
        <main className="p-6 md:p-8 space-y-6 max-w-3xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold flex items-center gap-2">
                <Settings size={22} /> Payroll / HMRC provider
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Illustrative / manual until a real provider is configured and returns FPS/EPS success.
              </p>
            </div>
            <Link href="/hr/payroll" className="text-sm text-[#D4A017] hover:underline">
              ← Payroll runs
            </Link>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm flex gap-2">
            <AlertTriangle className="shrink-0 text-amber-600" size={18} />
            <div>
              ZAAM never fabricates HMRC RTI success. Without{' '}
              <code className="text-xs">HR_PAYROLL_PROVIDER_URL</code> +{' '}
              <code className="text-xs">HR_PAYROLL_PROVIDER_KEY</code> (or stored credentials on{' '}
              <code className="text-xs">generic_http</code>), submissions stay{' '}
              <strong>not_configured</strong> / <strong>failed</strong>.
            </div>
          </div>

          {apiMissing && (
            <p className="text-sm text-rose-600">Phase 2 payroll provider API not deployed yet.</p>
          )}

          {loading ? (
            <p className="text-muted-foreground text-sm">Loading…</p>
          ) : (
            <form onSubmit={onSave} className="glass-panel rounded-2xl border border-border/50 p-6 space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Provider</label>
                <select
                  className={hrInputClass}
                  value={form.providerKey}
                  onChange={(e) =>
                    setForm({ ...form, providerKey: e.target.value as typeof form.providerKey })
                  }
                >
                  <option value="manual">Manual (export package only)</option>
                  <option value="stub">Stub (same as manual)</option>
                  <option value="generic_http">Generic HTTP webhook</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Display name</label>
                <input
                  className={hrInputClass}
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                Enabled for RTI attempts
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.useEnvCredentials}
                  onChange={(e) => setForm({ ...form, useEnvCredentials: e.target.checked })}
                />
                Use env credentials (<code className="text-xs">HR_PAYROLL_PROVIDER_*</code>)
              </label>
              {form.providerKey === 'generic_http' && !form.useEnvCredentials && (
                <>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">Provider URL</label>
                    <input
                      className={hrInputClass}
                      placeholder="https://…"
                      value={form.apiUrl}
                      onChange={(e) => setForm({ ...form, apiUrl: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      API key {meta?.hasStoredCredentials ? '(leave blank to keep existing)' : ''}
                    </label>
                    <input
                      type="password"
                      className={hrInputClass}
                      value={form.apiKey}
                      onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                      autoComplete="off"
                    />
                  </div>
                  {meta?.hasStoredCredentials && (
                    <label className="flex items-center gap-2 text-sm text-rose-600">
                      <input
                        type="checkbox"
                        checked={form.clearCredentials}
                        onChange={(e) => setForm({ ...form, clearCredentials: e.target.checked })}
                      />
                      Clear stored credentials
                    </label>
                  )}
                </>
              )}
              <div>
                <label className="text-xs font-medium text-muted-foreground">Notes</label>
                <textarea
                  className={hrTextareaClass}
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              {meta && (
                <dl className="grid grid-cols-2 gap-2 text-xs text-muted-foreground border-t border-border/40 pt-4">
                  <div>Env credentials present: {meta.envCredentialsPresent ? 'yes' : 'no'}</div>
                  <div>Stored credentials: {meta.hasStoredCredentials ? 'yes' : 'no'}</div>
                  <div>RTI capable (config): {meta.rtiCapable ? 'yes' : 'no'}</div>
                  <div>Compliance claim allowed: no</div>
                </dl>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#D4A017] hover:bg-[#c49415] text-white text-sm font-medium disabled:opacity-60"
              >
                <Save size={14} /> {saving ? 'Saving…' : 'Save provider'}
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
