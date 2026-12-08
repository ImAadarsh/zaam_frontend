'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Loader2, Mail, RefreshCw, Send } from 'lucide-react';
import { getMailDeliveryStatus, sendTestMail, verifyMailDelivery } from '@/lib/api';

type MailStatus = {
  enabled: boolean;
  provider: 'sendgrid' | 'smtp' | 'none';
  configured: boolean;
  fromEmail: string;
  fromName: string;
  replyTo: string;
  reason?: string;
  verify?: { ok: boolean; provider?: string; message: string } | null;
  sendgridDomains?: Array<{
    domain: string;
    subdomain: string;
    valid: boolean;
    dns: Array<{ type: string; host: string; data: string; valid: boolean }>;
  }> | null;
};

const providerLabel: Record<string, string> = {
  sendgrid: 'SendGrid',
  smtp: 'SMTP',
  none: 'Not configured'
};

export function EmailDeliveryCard({ defaultRecipient }: { defaultRecipient?: string }) {
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [to, setTo] = useState(defaultRecipient || '');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    try {
      setError(null);
      if (refresh) setChecking(true);
      const res = refresh ? await verifyMailDelivery() : await getMailDeliveryStatus();
      if (refresh) {
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                verify: res.data?.verify ?? prev.verify,
                sendgridDomains: res.data?.sendgridDomains ?? prev.sendgridDomains
              }
            : prev
        );
        toast.success('Email status refreshed');
      } else {
        setStatus(res.data as MailStatus);
      }
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || e?.message || 'Could not load email status');
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  async function onSendTest() {
    if (!to.trim()) {
      toast.error('Enter an email address to receive the test');
      return;
    }
    setSending(true);
    try {
      const res = await sendTestMail(to.trim());
      const provider = res.data?.provider ? ` via ${providerLabel[res.data.provider] || res.data.provider}` : '';
      toast.success(`Test email sent to ${to.trim()}${provider}`);
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || e?.message || 'Test email failed');
    } finally {
      setSending(false);
    }
  }

  const domainIssue = (status?.sendgridDomains || []).filter((d) => !d.valid);
  const healthy = Boolean(status?.configured && status?.verify?.ok);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Email delivery</h2>
        <button
          type="button"
          className="btn btn-outline text-xs"
          onClick={() => void load(true)}
          disabled={checking}
        >
          {checking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Re-check
        </button>
      </div>

      <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> Checking provider…
          </div>
        ) : error ? (
          <div className="flex items-start gap-2 text-sm text-red-700">
            <AlertTriangle size={16} className="mt-0.5" /> {error}
          </div>
        ) : status ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                  healthy
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {healthy ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                {providerLabel[status.provider] || status.provider}
              </span>
              <span className="text-xs text-muted-foreground">
                {status.configured ? 'Ready to send' : status.reason || 'Not ready'}
              </span>
            </div>

            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-muted-foreground text-xs">From address</dt>
                <dd className="font-mono text-xs break-all">{status.fromEmail || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-muted-foreground text-xs">From name</dt>
                <dd className="text-xs">{status.fromName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-muted-foreground text-xs">Reply-to</dt>
                <dd className="text-xs">{status.replyTo || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-muted-foreground text-xs">Provider check</dt>
                <dd className="text-xs">{status.verify?.message || 'Not checked'}</dd>
              </div>
            </dl>

            {status.provider === 'sendgrid' && status.sendgridDomains && status.sendgridDomains.length > 0 && (
              <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-2">
                <div className="text-xs font-medium">Sender authentication</div>
                {status.sendgridDomains.map((d) => (
                  <div key={`${d.subdomain}.${d.domain}`} className="text-xs">
                    <span className={`font-mono ${d.valid ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {d.valid ? '✓' : '✗'} {d.subdomain}.{d.domain}
                    </span>
                    {!d.valid && (
                      <p className="mt-1 text-muted-foreground">
                        Add the DNS records below at the domain registrar, then click Re-check.
                      </p>
                    )}
                  </div>
                ))}
                {domainIssue.length > 0 && (
                  <div className="overflow-auto">
                    <table className="w-full text-[11px]">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th className="text-left py-1 pr-3">Type</th>
                          <th className="text-left py-1 pr-3">Host</th>
                          <th className="text-left py-1">Value</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono">
                        {domainIssue.flatMap((d) =>
                          d.dns.map((rec) => (
                            <tr key={`${rec.type}-${rec.host}`} className="border-t border-border/40">
                              <td className="py-1 pr-3 uppercase">{rec.type}</td>
                              <td className="py-1 pr-3 break-all">{rec.host}</td>
                              <td className="py-1 break-all">{rec.data}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 sm:items-center pt-1">
              <div className="relative flex-1">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="email"
                  className="input w-full pl-9"
                  placeholder="you@company.com"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-primary text-sm" onClick={onSendTest} disabled={sending}>
                {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                Send test email
              </button>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
