'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { toast } from 'sonner';
import { API_BASE } from '@/lib/api';
import { clearSession, getSession } from '@/lib/auth';
import {
  Building2,
  Layers,
  ShieldCheck,
  UserCheck,
  Plus,
  LogOut,
  X,
  Pencil,
  UserPlus,
  Users
} from 'lucide-react';

type OverviewOrg = {
  id: string;
  name: string;
  legalName?: string | null;
  email?: string | null;
  phone?: string | null;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
  businessUnitsCount: number;
  admins: Array<{ id: string; fullName: string; email: string; status: string }>;
};

type OrgUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
  roles: string[];
};

export default function SuperAdminConsolePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalOrganizations: 0, totalBusinessUnits: 0, totalOrgAdmins: 0 });
  const [orgs, setOrgs] = useState<OverviewOrg[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Create Org + Admin form
  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Edit Organization modal
  const [editingOrg, setEditingOrg] = useState<OverviewOrg | null>(null);
  const [editOrgForm, setEditOrgForm] = useState({
    name: '',
    legalName: '',
    email: '',
    phone: '',
    status: 'active' as 'active' | 'inactive' | 'suspended'
  });

  // Add Admin to existing Org modal
  const [addAdminOrg, setAddAdminOrg] = useState<OverviewOrg | null>(null);
  const [newAdminForm, setNewAdminForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: ''
  });

  // Manage Org Users & Admins modal
  const [usersOrg, setUsersOrg] = useState<OverviewOrg | null>(null);
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [editingUser, setEditingUser] = useState<OrgUser | null>(null);
  const [editUserForm, setEditUserForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    status: 'active' as 'active' | 'inactive' | 'suspended',
    password: '',
    isAdmin: false
  });

  const authHeaders = () => {
    const s = getSession();
    return { Authorization: `Bearer ${s?.accessToken || ''}` };
  };

  const load = async () => {
    const s = getSession();
    if (!s?.accessToken || !s?.user?.roles?.includes('SUPER_ADMIN')) {
      router.replace('/super-admin/login');
      return;
    }
    setLoading(true);
    try {
      const { data } = await axios.get(`${API_BASE}/api/iam/organizations/super-admin/overview`, {
        headers: authHeaders()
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

  const openUsersModal = async (org: OverviewOrg) => {
    setUsersOrg(org);
    setEditingUser(null);
    setLoadingUsers(true);
    try {
      const { data } = await axios.get(`${API_BASE}/api/iam/organizations/super-admin/organizations/${org.id}/users`, {
        headers: authHeaders()
      });
      setOrgUsers(data.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to load organization users');
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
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
        { headers: authHeaders() }
      );
      toast.success(`Organization "${orgName}" and Admin created`);
      setShowCreateModal(false);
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

  const handleUpdateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    setSubmitting(true);
    try {
      await axios.patch(
        `${API_BASE}/api/iam/organizations/super-admin/organizations/${editingOrg.id}`,
        {
          name: editOrgForm.name.trim(),
          legalName: editOrgForm.legalName.trim() || null,
          email: editOrgForm.email.trim() || null,
          phone: editOrgForm.phone.trim() || null,
          status: editOrgForm.status
        },
        { headers: authHeaders() }
      );
      toast.success(`Updated organization "${editOrgForm.name}"`);
      setEditingOrg(null);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to update organization');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddOrgAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addAdminOrg) return;
    setSubmitting(true);
    try {
      await axios.post(
        `${API_BASE}/api/iam/organizations/super-admin/organizations/${addAdminOrg.id}/admins`,
        {
          fullName: newAdminForm.fullName.trim(),
          email: newAdminForm.email.trim(),
          phone: newAdminForm.phone.trim() || undefined,
          password: newAdminForm.password
        },
        { headers: authHeaders() }
      );
      toast.success(`Administrator added to "${addAdminOrg.name}"`);
      setAddAdminOrg(null);
      setNewAdminForm({ fullName: '', email: '', phone: '', password: '' });
      await load();
      if (usersOrg && usersOrg.id === addAdminOrg.id) {
        await openUsersModal(usersOrg);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to add administrator');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !usersOrg) return;
    setSubmitting(true);
    try {
      await axios.patch(
        `${API_BASE}/api/iam/organizations/super-admin/users/${editingUser.id}`,
        {
          firstName: editUserForm.firstName.trim(),
          lastName: editUserForm.lastName.trim(),
          email: editUserForm.email.trim(),
          phone: editUserForm.phone.trim() || null,
          status: editUserForm.status,
          password: editUserForm.password.trim() || undefined,
          isAdmin: editUserForm.isAdmin
        },
        { headers: authHeaders() }
      );
      toast.success('User profile updated');
      setEditingUser(null);
      await openUsersModal(usersOrg);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to update user');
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
            <p className="text-xs text-slate-400">Organizations, Administrators &amp; User Profile Governance</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreateModal(true)}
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
              Edit organizations, assign multiple administrators, or manage user profiles within any organization.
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
                    <th className="px-6 py-3 text-right">Actions</th>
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
                          <span className="text-amber-600 font-medium">No Admin assigned</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                          {o.status}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => {
                            setEditingOrg(o);
                            setEditOrgForm({
                              name: o.name,
                              legalName: o.legalName || '',
                              email: o.email || '',
                              phone: o.phone || '',
                              status: o.status || 'active'
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit Org
                        </button>
                        <button
                          onClick={() => {
                            setAddAdminOrg(o);
                            setNewAdminForm({ fullName: '', email: '', phone: '', password: '' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Add Admin
                        </button>
                        <button
                          onClick={() => openUsersModal(o)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Users &amp; Admins
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Create Organization + Admin Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Create Organization &amp; Assign Administrator</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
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
                  onClick={() => setShowCreateModal(false)}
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

      {/* Edit Organization Modal */}
      {editingOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Edit Organization</h3>
              <button onClick={() => setEditingOrg(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateOrg} className="space-y-3 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Organization Name *</label>
                <input
                  required
                  value={editOrgForm.name}
                  onChange={(e) => setEditOrgForm({ ...editOrgForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Legal Name</label>
                <input
                  value={editOrgForm.legalName}
                  onChange={(e) => setEditOrgForm({ ...editOrgForm, legalName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={editOrgForm.email}
                  onChange={(e) => setEditOrgForm({ ...editOrgForm, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  value={editOrgForm.phone}
                  onChange={(e) => setEditOrgForm({ ...editOrgForm, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={editOrgForm.status}
                  onChange={(e) => setEditOrgForm({ ...editOrgForm, status: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingOrg(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
                >
                  {submitting ? 'Saving…' : 'Save Organization'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Admin to Existing Organization Modal */}
      {addAdminOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Add Administrator — {addAdminOrg.name}</h3>
              <button onClick={() => setAddAdminOrg(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddOrgAdmin} className="space-y-3 mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  required
                  value={newAdminForm.fullName}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, fullName: e.target.value })}
                  placeholder="e.g. Jane Doe"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={newAdminForm.email}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, email: e.target.value })}
                  placeholder="admin@company.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  value={newAdminForm.phone}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newAdminForm.password}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, password: e.target.value })}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAddAdminOrg(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 disabled:opacity-50"
                >
                  {submitting ? 'Adding…' : 'Create & Assign Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Organization Users & Admins Modal */}
      {usersOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">Users &amp; Administrators — {usersOrg.name}</h3>
                <p className="text-xs text-slate-500">View all users &amp; administrators and edit profiles or Admin access.</p>
              </div>
              <button onClick={() => setUsersOrg(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingUser ? (
              <form onSubmit={handleUpdateUser} className="space-y-3 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
                    <input
                      required
                      value={editUserForm.firstName}
                      onChange={(e) => setEditUserForm({ ...editUserForm, firstName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Last Name</label>
                    <input
                      value={editUserForm.lastName}
                      onChange={(e) => setEditUserForm({ ...editUserForm, lastName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                    <input
                      type="email"
                      required
                      value={editUserForm.email}
                      onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                    <input
                      value={editUserForm.phone}
                      onChange={(e) => setEditUserForm({ ...editUserForm, phone: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                    <select
                      value={editUserForm.status}
                      onChange={(e) => setEditUserForm({ ...editUserForm, status: e.target.value as any })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">New Password (optional)</label>
                    <input
                      type="password"
                      minLength={6}
                      value={editUserForm.password}
                      onChange={(e) => setEditUserForm({ ...editUserForm, password: e.target.value })}
                      placeholder="Leave blank to keep current"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
                  <input
                    type="checkbox"
                    checked={editUserForm.isAdmin}
                    onChange={(e) => setEditUserForm({ ...editUserForm, isAdmin: e.target.checked })}
                  />
                  Organization Administrator (`ADMIN` role)
                </label>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Back to list
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
                  >
                    {submitting ? 'Saving…' : 'Save User Profile'}
                  </button>
                </div>
              </form>
            ) : loadingUsers ? (
              <div className="py-8 text-center text-sm text-slate-500">Loading users…</div>
            ) : orgUsers.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No users found in this organization. Use &ldquo;Add Admin&rdquo; to create an administrator.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">Roles</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {orgUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {`${u.firstName} ${u.lastName}`.trim() || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {u.roles.length ? (
                              u.roles.map((r) => (
                                <span
                                  key={r}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                    r === 'ADMIN'
                                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {r}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400">No roles</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 capitalize">{u.status}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            onClick={() => {
                              setEditingUser(u);
                              setEditUserForm({
                                firstName: u.firstName,
                                lastName: u.lastName,
                                email: u.email,
                                phone: u.phone,
                                status: u.status,
                                password: '',
                                isAdmin: u.roles.includes('ADMIN')
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit Profile
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
