'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/header';
import {
  BookOpen,
  ArrowLeft,
  Zap,
  Globe,
  Download,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  Boxes,
  HelpCircle,
  FileCode,
  Terminal,
  Settings
} from 'lucide-react';

export default function HowToConnectPage() {
  const [activeTab, setActiveTab] = useState<'shopify' | 'wordpress'>('shopify');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const API_ENDPOINT = 'https://erp-api-dev.zaamaitech.co.uk';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 lg:pl-64">
      <Header title="How to Connect" />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between pb-6 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500 font-medium mb-1">
              <Link href="/channels/stores" className="hover:text-slate-800">
                Connected Stores
              </Link>
              <span>/</span>
              <span className="text-slate-800 font-semibold">How to Connect</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <BookOpen className="w-7 h-7 text-indigo-600" />
              Store Connection & Integration Guide
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Step-by-step instructions to link your Shopify and WordPress / WooCommerce online stores to ZAAM ERP.
            </p>
          </div>

          <Link
            href="/channels/stores"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Connected Stores
          </Link>
        </div>

        {/* Platform Selector Tabs */}
        <div className="flex items-center gap-3 my-6">
          <button
            onClick={() => setActiveTab('shopify')}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-xl font-semibold text-sm transition-all border ${
              activeTab === 'shopify'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Zap className="w-4 h-4" />
            Connect Shopify Store
          </button>

          <button
            onClick={() => setActiveTab('wordpress')}
            className={`flex items-center gap-2.5 px-5 py-3 rounded-xl font-semibold text-sm transition-all border ${
              activeTab === 'wordpress'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Globe className="w-4 h-4" />
            Connect WordPress / WooCommerce
          </button>
        </div>

        {/* Tab 1: Shopify Guide */}
        {activeTab === 'shopify' && (
          <div className="space-y-6">
            {/* Overview Banner */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Zap className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-emerald-900">
                    Two Supported Ways to Connect Shopify
                  </h3>
                  <p className="text-sm text-emerald-800 mt-1">
                    You can either connect in 1-click via the <strong>Custom App Admin Token</strong> (instant) or via the <strong>OAuth Embedded App</strong>.
                    Both enable bidirectional order synchronization, automated inventory updates, and multi-location tracking.
                  </p>
                </div>
              </div>
            </div>

            {/* Method A: Admin Access Token (Recommended) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                    1
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">Method A: Using Shopify Custom App (Recommended)</h2>
                </div>
                <span className="text-xs px-2.5 py-1 bg-emerald-50 text-emerald-700 font-semibold rounded-full border border-emerald-200">
                  Takes ~2 minutes
                </span>
              </div>

              <ol className="space-y-4 text-sm text-slate-700 list-decimal list-inside pl-2">
                <li className="leading-relaxed">
                  Log in to your <strong>Shopify Admin</strong> (e.g.{' '}
                  <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded text-indigo-700">
                    https://admin.shopify.com/store/your-store
                  </code>
                  ).
                </li>
                <li className="leading-relaxed">
                  Navigate to <strong>Settings</strong> (bottom left) &rarr; <strong>Apps and sales channels</strong> &rarr; click{' '}
                  <strong>Develop apps</strong>.
                </li>
                <li className="leading-relaxed">
                  Click <strong>Create an app</strong>, name it <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">ZAAM ERP Sync</code>, and select your App developer account.
                </li>
                <li className="leading-relaxed">
                  Under <strong>Configuration</strong> &rarr; <strong>Admin API integration</strong>, select <strong>Configure</strong> and enable the following scopes:
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>• read_products, write_products</div>
                    <div>• read_inventory, write_inventory</div>
                    <div>• read_orders, write_orders</div>
                    <div>• read_locations, read_fulfillments, write_fulfillments</div>
                  </div>
                </li>
                <li className="leading-relaxed">
                  Click <strong>Save</strong>, then click <strong>Install app</strong>.
                </li>
                <li className="leading-relaxed">
                  Under <strong>API credentials</strong>, click <strong>Reveal token once</strong> to copy your{' '}
                  <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-xs text-rose-600">shpat_...</code> Admin API access token.
                </li>
                <li className="leading-relaxed">
                  Go to <Link href="/channels/stores" className="text-indigo-600 font-semibold hover:underline">Connected Stores</Link>, click <strong>+ Connect Shopify</strong>, paste your store domain and token, and click <strong>Save & Connect</strong>!
                </li>
              </ol>
            </div>

            {/* Method B: OAuth Install URL */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                    2
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">Method B: Direct OAuth App Install URL</h2>
                </div>
              </div>

              <p className="text-sm text-slate-600">
                If you have installed the ZAAM ERP Shopify App partner listing, simply open the authorization URL in your browser:
              </p>

              <div className="flex items-center justify-between bg-slate-900 text-emerald-400 p-3.5 rounded-xl font-mono text-xs overflow-x-auto">
                <span>{API_ENDPOINT}/api/shopify/auth?shop=YOUR_STORE.myshopify.com</span>
                <button
                  onClick={() =>
                    copyToClipboard(`${API_ENDPOINT}/api/shopify/auth?shop=YOUR_STORE.myshopify.com`, 'oauth_url')
                  }
                  className="ml-3 px-2 py-1 bg-slate-800 text-white rounded hover:bg-slate-700 flex items-center gap-1 shrink-0"
                >
                  {copiedKey === 'oauth_url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'oauth_url' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: WordPress / WooCommerce Guide */}
        {activeTab === 'wordpress' && (
          <div className="space-y-6">
            {/* Overview Banner */}
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Globe className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-blue-900">
                    Connecting WordPress & WooCommerce
                  </h3>
                  <p className="text-sm text-blue-800 mt-1">
                    Connect WooCommerce via the official <strong>ZAAM ERP WordPress Connector Plugin</strong> or directly through <strong>WooCommerce REST API Keys</strong>.
                    Enables real-time webhook order injection, stock deductions, and bidirectional order status updates.
                  </p>
                </div>
              </div>
            </div>

            {/* Plugin Download Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Download className="w-5 h-5 text-indigo-600" />
                    Step 1: Download the ZAAM Connector Plugin
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">
                    Upload this zip file to your WordPress website (<code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">wp-content/plugins</code>).
                  </p>
                </div>
                <a
                  href="/plugins/zaam-erp-connector.zip"
                  download
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors shrink-0"
                >
                  <Download className="w-4 h-4" />
                  Download zaam-erp-connector.zip
                </a>
              </div>

              <div className="mt-4 space-y-2 text-sm text-slate-700">
                <p>1. In your WordPress Admin, go to <strong>Plugins</strong> &rarr; <strong>Add New</strong> &rarr; <strong>Upload Plugin</strong>.</p>
                <p>2. Choose the downloaded <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">zaam-erp-connector.zip</code> and click <strong>Install Now</strong>.</p>
                <p>3. Click <strong>Activate Plugin</strong>.</p>
              </div>
            </div>

            {/* API Keys Setup Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-4">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                Step 2: Generate WooCommerce REST API Keys
              </h3>

              <ol className="space-y-4 text-sm text-slate-700 list-decimal list-inside pl-2">
                <li className="leading-relaxed">
                  In your WordPress admin dashboard, navigate to <strong>WooCommerce</strong> &rarr; <strong>Settings</strong> &rarr; <strong>Advanced</strong> tab &rarr; <strong>REST API</strong>.
                </li>
                <li className="leading-relaxed">
                  Click <strong>Add key</strong> or <strong>Create an API key</strong>.
                </li>
                <li className="leading-relaxed">
                  Enter Description: <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs">ZAAM ERP Integration</code>.
                </li>
                <li className="leading-relaxed">
                  Set <strong>Permissions</strong> to <strong>Read/Write</strong>.
                </li>
                <li className="leading-relaxed">
                  Click <strong>Generate API key</strong>.
                </li>
                <li className="leading-relaxed">
                  Copy your <strong>Consumer key</strong> (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs text-rose-600">ck_...</code>) and <strong>Consumer secret</strong> (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-xs text-rose-600">cs_...</code>).
                </li>
              </ol>
            </div>

            {/* Step 3: Link in Connected Stores */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-4">
                <Settings className="w-5 h-5 text-indigo-600" />
                Step 3: Save Connection in ZAAM ERP
              </h3>

              <p className="text-sm text-slate-600">
                Once you have your WooCommerce URL, Consumer Key, and Consumer Secret:
              </p>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-sm text-slate-700">
                <p>1. Go to <Link href="/channels/stores" className="text-indigo-600 font-semibold hover:underline">Connected Stores</Link>.</p>
                <p>2. Click <strong>+ Connect WordPress</strong> button.</p>
                <p>3. Enter your Store Display Name, Website URL (e.g. <code className="bg-white px-1.5 py-0.5 rounded border border-slate-300 font-mono text-xs">https://yourstore.com</code>), Consumer Key, and Consumer Secret.</p>
                <p>4. Click <strong>Save & Connect</strong>.</p>
                <p>5. Click <strong>Test</strong> on the store table row to verify immediate bi-directional communication.</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
