'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { toast } from 'sonner';
import { API_BASE } from '@/lib/api';
import { clearSession, getSession } from '@/lib/auth';
import { Building2, Layers, ShieldCheck, UserCheck, Plus, LogOut, X } from 'lucide-react';

type OverviewOrg = {
  id: string;
  name: string;
  legalName?: string | null;
  email?: string | null;
  phone?: string | null;
  status: string;
  createdAt: string;
  businessUnitsCount: number;
  admins: Array<{ id: string; fullName: string; email: string; status: string }>;
};

export default function SuperAdminConsolePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalOrganizations: 0, totalBusinessUnits: 0, totalOrgAdmins: 0 });
  const [orgs, setOrgs] = useState<OverviewOrg[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const load = async () => {
    const s = getSession();
    if (!s?.accessToken || !s?.user?.roles?.includes('SUPER_ADMIN')) {
      router.replace('/super-admin/login');
      return;
    }
    setLoading(true);
    try {
      const { data } = await axios.get(`${API_BASE}/api/iam/organizations/super-admin/overview`, {
        headers: { Authorization: `Bearer ${s.accessToken}` }
      });
      setStats(data.data?.stats || { totalOrganizations: 0, totalBusinessUnits: 0, totalOrgAdmins: 0 });
      setOrgs(data.data?.organizations || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    const s = getSession();
    if (!s?.accessToken) return;
    setSubmitting(true);
    try {
      await axios.post(
        `${API_BASE}/api/iam/organizations/super-admin/provision`,
        {
          organizationName: orgName.trim(),
          legalName: legalName.trim() || undefined,
          organizationEmail: orgEmail.trim() || undefined,
          organizationPhone: orgPhone.trim() || undefined,
          adminFullName: adminFullName.trim(),
          adminEmail: adminEmail.trim(),
          adminPassword
        },
        { headers: { Authorization: `Bearer ${s.accessToken}` } }
      );
      toast.success(`Organization "${orgName}" and Admin created`);
      setShowModal(false);
      setOrgName('');
      setLegalName('');
      setOrgEmail('');
      setOrgPhone('');
      setAdminFullName('');
      setAdminEmail('');
      setAdminPassword('');
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to create organization');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    clearSession();
    router.replace('/super-admin/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-950 text-white border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-indigo-400 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">ZAAM Super Admin Console</h1>
            <p className="text-xs text-slate-400">Organization Provisioning &amp; Platform Overview</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            Create Organization &amp; Admin
          </button>
          <button
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="w-full px-6 py-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Organizations</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">{stats.totalOrganizations}</div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Businesses (BUs)</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">{stats.totalBusinessUnits}</div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Organization Admins</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">{stats.totalOrgAdmins}</div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Organizations Overview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Organization settings, stores, inventory, and operations are managed exclusively by each organization&apos;s Administrator.
            </p>
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading organizations…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">Organization</th>
                    <th className="px-6 py-3">Contact</th>
                    <th className="px-6 py-3">Businesses (BUs)</th>
                    <th className="px-6 py-3">Assigned Administrator(s)</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {orgs.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="font-semibold text-slate-900">{o.name}</div>
                        {o.legalName && <div className="text-xs text-slate-500">{o.legalName}</div>}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-600">
                        <div>{o.email || '—'}</div>
                        <div>{o.phone || ''}</div>
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-slate-800">{o.businessUnitsCount}</td>
                      <td className="px-6 py-3.5 text-xs">
                        {o.admins.length ? (
                          <div className="space-y-1">
                            {o.admins.map((a) => (
                              <div key={a.id} className="text-slate-700">
                                <span className="font-medium">{a.fullName}</span>{' '}
                                <span className="text-slate-500">({a.email})</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-amber-600">No Admin assigned</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                          {o.status}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-500">
                        {o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Create Organization &amp; Assign Administrator</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleProvision} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Organization Name *</label>
                  <input
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. Acme Retail Ltd"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Legal Name</label>
                  <input
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Organization Phone</label>
                  <input
                    value={orgPhone}
                    onChange={(e) => setOrgPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Organization Email</label>
                  <input
                    type="email"
                    value={orgEmail}
                    onChange={(e) => setOrgEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Organization Administrator</div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Admin Full Name *</label>
                  <input
                    required
                    value={adminFullName}
                    onChange={(e) => setAdminFullName(e.target.value)}
                    placeholder="e.g. John Smith"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Admin Email *</label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@acmeretail.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Admin Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 disabled:opacity-50"
                >
                  {submitting ? 'Creating…' : 'Create Organization & Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
