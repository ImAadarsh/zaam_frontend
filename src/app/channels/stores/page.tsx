'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Header } from '@/components/header';
import {
  listOrganizations,
  listWarehouses,
  API_BASE,
  getChannelPricingTargets,
  updateChannelPricingTarget,
  type ChannelPricingTarget,
  type ChannelPricingRuleType
} from '@/lib/api';
import { getSession } from '@/lib/auth';
import { useSession } from '@/hooks/use-session';
import { toast } from 'sonner';
import axios from 'axios';
import {
  Store,
  Globe,
  ExternalLink,
  RefreshCw,
  Trash2,
  Plus,
  BookOpen,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  KeyRound,
  Warehouse,
  Boxes,
  Zap,
  Check,
  ShieldCheck,
  Layers
} from 'lucide-react';

type StoreConnection = {
  id: string;
  name: string;
  channel: 'shopify' | 'wordpress' | 'woocommerce';
  shopDomain?: string | null;
  storeUrl?: string | null;
  keyHint?: string | null;
  status: 'active' | 'inactive';
  warehouseId?: string | null;
  warehouseName?: string | null;
  warehouseIds?: string[];
  syncIntervalMinutes?: number;
  lastAutoSyncAt?: string | null;
  lastTestedAt?: string | null;
  lastTestOk?: boolean | null;
  lastTestMessage?: string | null;
  createdAt?: string;
};

export default function ConnectedStoresPage() {
  const { session } = useSession();
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<StoreConnection[]>([]);
  const [pricingTargets, setPricingTargets] = useState<ChannelPricingTarget[]>([]);
  const [savingRuleKey, setSavingRuleKey] = useState<string | null>(null);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');

  const [testingId, setTestingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // New Store Modal state
  const [modalType, setModalType] = useState<'shopify' | 'wordpress' | null>(null);
  const [storeName, setStoreName] = useState('');
  const [storeAddress, setStoreAddress] = useState(''); // domain or url
  const [storeKey, setStoreKey] = useState(''); // token or consumerKey
  const [storeSecret, setStoreSecret] = useState(''); // consumerSecret for woo
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const headers = useMemo(() => {
    const s = getSession();
    return {
      Authorization: s?.accessToken ? `Bearer ${s.accessToken}` : '',
      'Content-Type': 'application/json'
    };
  }, [session]);

  // Load organizations
  useEffect(() => {
    const userOrgId = session?.user?.organizationId;
    const isSuperAdmin = session?.user?.roles?.includes('SUPER_ADMIN');
    if (userOrgId && !isSuperAdmin) {
      setSelectedOrgId(userOrgId);
    }
    async function loadOrgs() {
      try {
        const res = await listOrganizations();
        const list = res.data || [];
        setOrganizations(list);
        if (list.length > 0) {
          if (userOrgId && !isSuperAdmin) {
            setSelectedOrgId(userOrgId);
          } else if (!selectedOrgId) {
            setSelectedOrgId(userOrgId || list[0].id);
          }
        }
      } catch (e) {
        console.error('Failed to load orgs', e);
      }
    }
    loadOrgs();
  }, [session]);

  // Load Warehouses for selected Org
  useEffect(() => {
    if (!selectedOrgId) return;
    async function loadWhs() {
      try {
        const res = await listWarehouses({ organizationId: selectedOrgId });
        setWarehouses(res.data || []);
      } catch (e) {
        console.error('Failed to load warehouses', e);
      }
    }
    loadWhs();
  }, [selectedOrgId]);

  // Fetch all stores for the selected org (Shopify & WordPress)
  const fetchStores = async () => {
    if (!selectedOrgId) return;
    setLoading(true);
    try {
      const [shopifyRes, wpRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/api/shopify/stores?organizationId=${selectedOrgId}`, { headers }),
        axios.get(`${API_BASE}/api/wordpress-plugin/stores?organizationId=${selectedOrgId}`, { headers })
      ]);

      const combined: StoreConnection[] = [];

      if (shopifyRes.status === 'fulfilled' && shopifyRes.value.data?.data) {
        shopifyRes.value.data.data.forEach((s: any) => {
          combined.push({
            ...s,
            channel: 'shopify',
            storeUrl: s.storeUrl || (s.shopDomain ? `https://${s.shopDomain}` : '')
          });
        });
      }

      if (wpRes.status === 'fulfilled' && wpRes.value.data?.data) {
        wpRes.value.data.data.forEach((w: any) => {
          combined.push({
            ...w,
            channel: 'wordpress',
            shopDomain: w.shopDomain || (w.storeUrl ? new URL(w.storeUrl.startsWith('http') ? w.storeUrl : `https://${w.storeUrl}`).hostname : '')
          });
        });
      }

      setStores(combined);
      try {
        const ptRes = await getChannelPricingTargets(selectedOrgId);
        setPricingTargets(ptRes.data || []);
      } catch {
        // non-blocking
      }
    } catch (err: any) {
      toast.error('Failed to load connected stores: ' + (err.message || 'Server error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedOrgId) {
      fetchStores();
    }
  }, [selectedOrgId, headers]);

  // Test connection
  const handleTestConnection = async (store: StoreConnection) => {
    setTestingId(store.id);
    try {
      const res = await axios.post(`${API_BASE}/api/catalog/channel-connections/${store.id}/test`, {}, { headers });
      if (res.data?.data?.ok) {
        toast.success(`Connection verified successfully! (${res.data.data.message || 'Connected'})`);
      } else {
        toast.warning(res.data?.data?.message || 'Connection test returned a warning.');
      }
      fetchStores();
    } catch (err: any) {
      toast.error('Test connection failed: ' + (err.response?.data?.error?.message || err.message));
    } finally {
      setTestingId(null);
    }
  };

  // Trigger Inventory Sync
  const handleSyncInventory = async (store: StoreConnection) => {
    setSyncingId(store.id);
    try {
      const endpoint = store.channel === 'shopify'
        ? `${API_BASE}/api/shopify/stores/${store.id}/sync-inventory`
        : `${API_BASE}/api/wordpress-plugin/stores/${store.id}/sync-inventory`;

      const res = await axios.post(endpoint, { organizationId: selectedOrgId }, { headers });
      toast.success(res.data?.message || `Inventory sync completed for ${store.name}`);
      fetchStores();
    } catch (err: any) {
      toast.error('Inventory sync failed: ' + (err.response?.data?.error?.message || err.message));
    } finally {
      setSyncingId(null);
    }
  };

  // Disconnect / Delete Store
  const handleDeleteStore = async (store: StoreConnection) => {
    if (!confirm(`Are you sure you want to disconnect "${store.name}"? This will pause automatic stock and order syncing.`)) {
      return;
    }
    setDeletingId(store.id);
    try {
      await axios.delete(`${API_BASE}/api/catalog/channel-connections/${store.id}`, { headers });
      toast.success(`Store "${store.name}" disconnected.`);
      setStores((prev) => prev.filter((s) => s.id !== store.id));
    } catch (err: any) {
      toast.error('Failed to disconnect store: ' + (err.response?.data?.error?.message || err.message));
    } finally {
      setDeletingId(null);
    }
  };

  // Add Store Submit
  const handleAddStoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId) {
      toast.error('Please select an organization first.');
      return;
    }
    setSubmitting(true);
    try {
      if (modalType === 'shopify') {
        let domain = storeAddress.trim().toLowerCase();
        domain = domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        if (!domain.includes('.')) domain = `${domain}.myshopify.com`;

        await axios.post(
          `${API_BASE}/api/shopify/stores/connect`,
          {
            organizationId: selectedOrgId,
            name: storeName.trim() || domain,
            shopDomain: domain,
            accessToken: storeKey.trim(),
            warehouseId: selectedWarehouseId || undefined
          },
          { headers }
        );
        toast.success(`Shopify store "${domain}" linked successfully!`);
      } else if (modalType === 'wordpress') {
        let url = storeAddress.trim();
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          url = `https://${url}`;
        }
        url = url.replace(/\/$/, '');

        await axios.post(
          `${API_BASE}/api/wordpress-plugin/stores/connect`,
          {
            organizationId: selectedOrgId,
            name: storeName.trim() || new URL(url).hostname,
            storeUrl: url,
            consumerKey: storeKey.trim(),
            consumerSecret: storeSecret.trim(),
            warehouseId: selectedWarehouseId || undefined
          },
          { headers }
        );
        toast.success(`WordPress store linked successfully!`);
      }

      setModalType(null);
      setStoreName('');
      setStoreAddress('');
      setStoreKey('');
      setStoreSecret('');
      setSelectedWarehouseId('');
      fetchStores();
    } catch (err: any) {
      toast.error('Failed to link store: ' + (err.response?.data?.error?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 lg:pl-64">
      <Header title="Connected Stores" />

      <main className="w-full px-4 sm:px-6 lg:px-8 pt-6">
        {/* Top Header Breadcrumb & Actions */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500 font-medium mb-1">
              <span>Channels & Integrations</span>
              <span>/</span>
              <span className="text-slate-800 font-semibold">Connected Stores</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <Store className="w-7 h-7 text-indigo-600" />
              Connected Stores & Channels
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Manage your live Shopify and WordPress/WooCommerce channels with bidirectional stock and order synchronization.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {organizations.length > 1 && (
              <select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm shadow-sm font-medium focus:ring-2 focus:ring-indigo-500"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    Org: {org.name}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={fetchStores}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-sm"
              title="Refresh list"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <Link
              href="/channels/how-to-connect"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-sm font-medium transition-colors"
            >
              <BookOpen className="w-4 h-4 text-slate-600" />
              How to Connect
            </Link>

            <button
              onClick={() => {
                setModalType('shopify');
                setStoreName('');
                setStoreAddress('');
                setStoreKey('');
                setStoreSecret('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Connect Shopify
            </button>

            <button
              onClick={() => {
                setModalType('wordpress');
                setStoreName('');
                setStoreAddress('');
                setStoreKey('');
                setStoreSecret('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Connect WordPress
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-semibold text-slate-500 tracking-wider">Total Connected</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{stores.length}</p>
              <p className="text-xs text-slate-500 mt-0.5">Active webstores linked to ERP</p>
            </div>
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center">
              <Store className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-semibold text-slate-500 tracking-wider">Shopify Stores</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                {stores.filter((s) => s.channel === 'shopify').length}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Direct API & webhook sync</p>
            </div>
            <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-semibold text-slate-500 tracking-wider">WordPress / WooCommerce</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">
                {stores.filter((s) => s.channel === 'wordpress' || s.channel === 'woocommerce').length}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Plugin & REST API connector</p>
            </div>
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
              <Globe className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Store Listing Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Configured Channel Connections</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every sale placed in these stores creates an ERP order, and catalogue updates automatically adjust stock.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
              <p className="text-sm font-medium">Loading connected stores...</p>
            </div>
          ) : stores.length === 0 ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <Store className="w-12 h-12 text-slate-300 mb-3" />
              <h3 className="text-base font-semibold text-slate-800">No stores connected yet</h3>
              <p className="text-sm text-slate-500 max-w-md mt-1 mb-6">
                Connect your first Shopify or WordPress store to start syncing your product catalog, real-time stock levels, and incoming customer orders.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setModalType('shopify')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg shadow-sm"
                >
                  Connect Shopify
                </button>
                <button
                  onClick={() => setModalType('wordpress')}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm"
                >
                  Connect WordPress
                </button>
                <Link
                  href="/channels/how-to-connect"
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg"
                >
                  View Setup Guide
                </Link>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th scope="col" className="px-6 py-3.5">Store Name</th>
                    <th scope="col" className="px-6 py-3.5">Platform</th>
                    <th scope="col" className="px-6 py-3.5">Store Domain / URL</th>
                    <th scope="col" className="px-6 py-3.5">Linked Warehouse</th>
                    <th scope="col" className="px-6 py-3.5">Status</th>
                    <th scope="col" className="px-6 py-3.5">Credentials Hint</th>
                    <th scope="col" className="px-6 py-3.5">Last Sync / Health</th>
                    <th scope="col" className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stores.map((store) => {
                    const isShopify = store.channel === 'shopify';
                    const externalUrl = store.storeUrl || (store.shopDomain ? `https://${store.shopDomain}` : '#');
                    const isTesting = testingId === store.id;
                    const isSyncing = syncingId === store.id;
                    const isDeleting = deletingId === store.id;

                    return (
                      <tr key={store.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Store Name */}
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-900">{store.name}</div>
                          <div className="text-xs text-slate-400">ID: {store.id.slice(0, 8)}...</div>
                        </td>

                        {/* Platform Badge */}
                        <td className="px-6 py-4">
                          {isShopify ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <Zap className="w-3.5 h-3.5 text-emerald-600" />
                              Shopify
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              <Globe className="w-3.5 h-3.5 text-blue-600" />
                              WordPress / Woo
                            </span>
                          )}
                        </td>

                        {/* Domain / URL */}
                        <td className="px-6 py-4">
                          <a
                            href={externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-indigo-600 hover:text-indigo-800 hover:underline"
                          >
                            {store.shopDomain || store.storeUrl || '—'}
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        </td>

                        {/* Linked Warehouse */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                            <Warehouse className="w-3.5 h-3.5 text-slate-400" />
                            {store.warehouseName || (store.warehouseId ? `Warehouse ${store.warehouseId.slice(0, 6)}` : 'Primary Warehouse')}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4">
                          {store.status === 'active' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                              <CheckCircle2 className="w-3 h-3 text-green-600" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              <XCircle className="w-3 h-3 text-slate-400" />
                              Inactive
                            </span>
                          )}
                        </td>

                        {/* Credentials Hint */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1 text-xs font-mono text-slate-500">
                            <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                            {store.keyHint || '••••••••'}
                          </div>
                        </td>

                        {/* Last Sync / Test Info */}
                        <td className="px-6 py-4">
                          <div className="text-xs text-slate-600">
                            {store.lastAutoSyncAt ? (
                              <span>Synced: {new Date(store.lastAutoSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            ) : store.lastTestedAt ? (
                              <span className={store.lastTestOk ? 'text-green-600' : 'text-amber-600'}>
                                {store.lastTestOk ? 'Verified' : 'Check settings'}
                              </span>
                            ) : (
                              <span className="text-slate-400">Not verified</span>
                            )}
                          </div>
                          {store.lastTestMessage && (
                            <p className="text-[11px] text-slate-400 truncate max-w-xs" title={store.lastTestMessage}>
                              {store.lastTestMessage}
                            </p>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right space-x-2">
                          <button
                            onClick={() => handleSyncInventory(store)}
                            disabled={isSyncing}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors"
                            title="Force ERP stock sync to this store"
                          >
                            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                            Sync Stock
                          </button>

                          <button
                            onClick={() => handleTestConnection(store)}
                            disabled={isTesting}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors"
                            title="Test API credentials"
                          >
                            <ShieldCheck className={`w-3 h-3 text-slate-500 ${isTesting ? 'animate-pulse' : ''}`} />
                            Test
                          </button>

                          <button
                            onClick={() => handleDeleteStore(store)}
                            disabled={isDeleting}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors"
                            title="Disconnect store"
                          >
                            <Trash2 className="w-3 h-3" />
                            Disconnect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Channel Pricing Rules & Independent Sync Controls */}
        <div className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Channel Pricing Rules & Sync Policies</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Precedence: <span className="font-medium text-slate-700">Product Override &rarr; Channel Rule &rarr; ERP Base Price</span>. Configure independent price vs inventory sync per channel.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Channel</th>
                  <th className="px-6 py-3">Pricing Rule</th>
                  <th className="px-6 py-3">Rule Value</th>
                  <th className="px-6 py-3">Price Sync</th>
                  <th className="px-6 py-3">Inventory Sync</th>
                  <th className="px-6 py-3">Price Ownership</th>
                  <th className="px-6 py-3 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {pricingTargets.map((t) => (
                  <tr key={t.channelKey} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-medium text-slate-900">{t.label}</td>
                    <td className="px-6 py-3">
                      <select
                        value={t.ruleType}
                        onChange={(e) =>
                          setPricingTargets((prev) =>
                            prev.map((x) =>
                              x.channelKey === t.channelKey
                                ? { ...x, ruleType: e.target.value as ChannelPricingRuleType }
                                : x
                            )
                          )
                        }
                        className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                      >
                        <option value="none">None (Base Price)</option>
                        <option value="percent_markup">+ % Markup</option>
                        <option value="percent_discount">- % Discount</option>
                        <option value="fixed_markup">+ Fixed Markup</option>
                        <option value="fixed_discount">- Fixed Discount</option>
                      </select>
                    </td>
                    <td className="px-6 py-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={t.ruleType === 'none'}
                        value={t.ruleValue}
                        onChange={(e) =>
                          setPricingTargets((prev) =>
                            prev.map((x) =>
                              x.channelKey === t.channelKey ? { ...x, ruleValue: Number(e.target.value) || 0 } : x
                            )
                          )
                        }
                        className="w-24 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs disabled:bg-slate-100"
                      />
                    </td>
                    <td className="px-6 py-3">
                      <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={t.syncPrice}
                          onChange={(e) =>
                            setPricingTargets((prev) =>
                              prev.map((x) =>
                                x.channelKey === t.channelKey ? { ...x, syncPrice: e.target.checked } : x
                              )
                            )
                          }
                          className="rounded border-slate-300"
                        />
                        <span>{t.syncPrice ? 'Enabled' : 'Paused'}</span>
                      </label>
                    </td>
                    <td className="px-6 py-3">
                      <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={t.syncInventory}
                          onChange={(e) =>
                            setPricingTargets((prev) =>
                              prev.map((x) =>
                                x.channelKey === t.channelKey ? { ...x, syncInventory: e.target.checked } : x
                              )
                            )
                          }
                          className="rounded border-slate-300"
                        />
                        <span>{t.syncInventory ? 'Enabled' : 'Paused'}</span>
                      </label>
                    </td>
                    <td className="px-6 py-3">
                      <select
                        value={t.priceOwnership}
                        onChange={(e) =>
                          setPricingTargets((prev) =>
                            prev.map((x) =>
                              x.channelKey === t.channelKey
                                ? { ...x, priceOwnership: e.target.value as 'erp' | 'channel' }
                                : x
                            )
                          )
                        }
                        className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                      >
                        <option value="erp">ERP Owned</option>
                        <option value="channel">Channel Owned</option>
                      </select>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        disabled={savingRuleKey === t.channelKey}
                        onClick={async () => {
                          setSavingRuleKey(t.channelKey);
                          try {
                            await updateChannelPricingTarget({ ...t, organizationId: selectedOrgId });
                            toast.success(`Saved pricing rule for ${t.label}`);
                          } catch (err: any) {
                            toast.error(err?.response?.data?.error?.message || 'Failed to save rule');
                          } finally {
                            setSavingRuleKey(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                      >
                        {savingRuleKey === t.channelKey ? 'Saving…' : 'Save'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Add Store Modal */}
      {modalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 overflow-hidden">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                {modalType === 'shopify' ? (
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    <Zap className="w-5 h-5" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                    <Globe className="w-5 h-5" />
                  </div>
                )}
                <h3 className="text-lg font-bold text-slate-900">
                  {modalType === 'shopify' ? 'Connect Shopify Store' : 'Connect WordPress / WooCommerce'}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddStoreSubmit} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Store Display Name
                </label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder={modalType === 'shopify' ? 'e.g. My UK Shopify Store' : 'e.g. Main WooCommerce Shop'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  {modalType === 'shopify' ? 'Shopify Domain (*.myshopify.com)' : 'WordPress Website URL'}
                </label>
                <input
                  type="text"
                  required
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  placeholder={modalType === 'shopify' ? 'my-shop.myshopify.com' : 'https://example.com'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  {modalType === 'shopify' ? 'Admin Access Token (shpat_...)' : 'WooCommerce Consumer Key (ck_...)'}
                </label>
                <input
                  type="password"
                  required
                  value={storeKey}
                  onChange={(e) => setStoreKey(e.target.value)}
                  placeholder={modalType === 'shopify' ? 'shpat_xxxxxxxxxxxxxxxx' : 'ck_xxxxxxxxxxxxxxxx'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {modalType === 'wordpress' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    WooCommerce Consumer Secret (cs_...)
                  </label>
                  <input
                    type="password"
                    required
                    value={storeSecret}
                    onChange={(e) => setStoreSecret(e.target.value)}
                    placeholder="cs_xxxxxxxxxxxxxxxx"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono text-xs focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}

              {warehouses.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Deduct Stock From Warehouse
                  </label>
                  <select
                    value={selectedWarehouseId}
                    onChange={(e) => setSelectedWarehouseId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Default (Auto-select primary)</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name} {wh.code ? `(${wh.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-white rounded-lg text-sm font-medium shadow-sm flex items-center gap-1.5 ${
                    modalType === 'shopify' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save & Connect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
