'use client';

import React, { useEffect, useState } from 'react';
import {
  getChannelPricingTargets,
  getItemChannelPricing,
  saveItemChannelPricing,
  type ChannelPricingTarget
} from '@/lib/api';
import { toast } from 'sonner';

export interface PendingChannelOverrideMap {
  // key: `${variantIdx}:${channelKey}` -> string price
  [key: string]: string;
}

function applyRule(base: number, t: ChannelPricingTarget): { price: number; source: 'rule' | 'base' } {
  const b = Number(base) || 0;
  const v = Number(t.ruleValue) || 0;
  if (!v || t.ruleType === 'none') return { price: Math.round(b * 100) / 100, source: 'base' };
  let calc = b;
  if (t.ruleType === 'percent_markup') calc = b * (1 + v / 100);
  else if (t.ruleType === 'percent_discount') calc = Math.max(0, b * (1 - v / 100));
  else if (t.ruleType === 'fixed_markup') calc = b + v;
  else if (t.ruleType === 'fixed_discount') calc = Math.max(0, b - v);
  return { price: Math.round(calc * 100) / 100, source: 'rule' };
}

function pushBadge(status?: string) {
  switch (status) {
    case 'success':
      return <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">Success</span>;
    case 'error':
      return <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-50 text-red-700 border border-red-200">Error</span>;
    case 'no_change':
      return <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">No Change</span>;
    default:
      return <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">Pending</span>;
  }
}

export function ChannelPricingCard({
  itemId,
  organizationId,
  currencySymbol = '£',
  draftVariants,
  pendingOverrides,
  onPendingOverridesChange
}: {
  itemId?: string;
  organizationId?: string;
  currencySymbol?: string;
  draftVariants: Array<{ id?: string; sku: string; name: string; price: string }>;
  pendingOverrides: PendingChannelOverrideMap;
  onPendingOverridesChange: (next: PendingChannelOverrideMap) => void;
}) {
  const [targets, setTargets] = useState<ChannelPricingTarget[]>([]);
  const [serverData, setServerData] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (itemId) {
          const res = await getItemChannelPricing(itemId, organizationId);
          if (!active) return;
          setServerData(res.data);
          setTargets(res.data?.channels || []);
          const nextMap: PendingChannelOverrideMap = {};
          for (const v of res.data?.variants || []) {
            for (const ch of res.data?.channels || []) {
              const p = v.prices?.[ch.channelKey];
              if (p?.overridePrice !== null && p?.overridePrice !== undefined) {
                nextMap[`v:${v.id}:${ch.channelKey}`] = String(p.overridePrice);
              }
            }
          }
          onPendingOverridesChange(nextMap);
        } else if (organizationId) {
          const res = await getChannelPricingTargets(organizationId);
          if (!active) return;
          setTargets(res.data || []);
        }
      } catch {
        // non-blocking
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [itemId, organizationId]);

  const handleSaveNow = async () => {
    if (!itemId || !serverData?.variants?.length) return;
    setSaving(true);
    try {
      const entries: Array<{ targetType: 'variant' | 'group'; targetId: string; channelKey: string; overridePrice: number | null }> = [];
      for (const v of serverData.variants) {
        for (const ch of targets) {
          const raw = pendingOverrides[`v:${v.id}:${ch.channelKey}`] ?? '';
          entries.push({
            targetType: 'variant',
            targetId: String(v.id),
            channelKey: ch.channelKey,
            overridePrice: raw.trim() === '' ? null : Number(raw)
          });
        }
      }
      const res = await saveItemChannelPricing(itemId, entries, organizationId);
      setServerData(res.data);
      toast.success('Channel prices saved');
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Failed to save channel prices');
    } finally {
      setSaving(false);
    }
  };

  if (!targets.length) return null;

  return (
    <div className="bg-card border border-border rounded-lg p-5 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold">Multichannel Pricing (Channel Overrides &amp; Rules)</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Precedence: <span className="font-medium text-foreground">Channel Override &rarr; Channel Rule &rarr; Base Price</span>. Leave override blank to inherit the channel rule or ERP base price.
          </p>
        </div>
        {itemId && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveNow}
            className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Channel Prices'}
          </button>
        )}
      </div>

      <div className="overflow-x-auto border border-border rounded-md">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 border-b border-border text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Variant / SKU</th>
              <th className="px-3 py-2 font-medium">Base Price</th>
              {targets.map((t) => (
                <th key={t.channelKey} className="px-3 py-2 font-medium min-w-[160px]">
                  <div>{t.label}</div>
                  {t.ruleType !== 'none' && t.ruleValue > 0 && (
                    <div className="text-[10px] text-muted-foreground font-normal">
                      Rule: {t.ruleType.replace('_', ' ')} ({t.ruleValue})
                    </div>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {draftVariants.map((dv, idx) => {
              const serverVar = itemId
                ? (serverData?.variants || []).find((sv: any) => String(sv.id) === String(dv.id) || sv.sku === dv.sku)
                : null;
              const basePrice = Number(dv.price || serverVar?.basePrice || 0);
              const keyPrefix = serverVar ? `v:${serverVar.id}` : `idx:${idx}`;

              return (
                <tr key={dv.id || idx} className="align-top">
                  <td className="px-3 py-2.5 font-medium">
                    <div>{dv.name || dv.sku || `Variant #${idx + 1}`}</div>
                    {dv.sku && <div className="text-[10px] text-muted-foreground font-mono">{dv.sku}</div>}
                  </td>
                  <td className="px-3 py-2.5 font-semibold">
                    {currencySymbol}{basePrice.toFixed(2)}
                  </td>
                  {targets.map((t) => {
                    const mapKey = `${keyPrefix}:${t.channelKey}`;
                    const ovRaw = pendingOverrides[mapKey] ?? '';
                    const hasOv = ovRaw.trim() !== '' && !Number.isNaN(Number(ovRaw));
                    const ruleCalc = applyRule(basePrice, t);
                    const finalPrice = hasOv ? Math.round(Number(ovRaw) * 100) / 100 : ruleCalc.price;
                    const source = hasOv ? 'override' : ruleCalc.source;
                    const srvInfo = serverVar?.prices?.[t.channelKey];

                    return (
                      <td key={t.channelKey} className="px-3 py-2 space-y-1">
                        <div className="flex items-center gap-1">
                          <span className="text-muted-foreground">{currencySymbol}</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder={ruleCalc.price.toFixed(2)}
                            value={ovRaw}
                            onChange={(e) =>
                              onPendingOverridesChange({
                                ...pendingOverrides,
                                [mapKey]: e.target.value
                              })
                            }
                            className="w-24 px-2 py-1 border border-border rounded bg-background text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-muted-foreground">
                            Final: <strong className="text-foreground">{currencySymbol}{finalPrice.toFixed(2)}</strong> ({source})
                          </span>
                          {(t.channelType === 'shopify' || t.channelType === 'wordpress') &&
                            srvInfo &&
                            pushBadge(srvInfo.pushStatus)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
