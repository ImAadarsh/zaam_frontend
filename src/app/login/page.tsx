'use client';
import Image from 'next/image';
import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { login, getGoogleAuthUrl } from '@/lib/api';
import { setSession } from '@/lib/auth';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { BrandTile } from '@/components/shell-parts';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    // Check for error messages from OAuth callback
    const error = searchParams.get('error');
    const message = searchParams.get('message');
    const reason = searchParams.get('reason');
    if (error && message) {
      toast.error(message);
      // Clean up URL
      router.replace('/login');
      return;
    }
    if (reason === 'expired') {
      toast.message('Your session ended. Please sign in again.');
      router.replace('/login');
    }
  }, [searchParams, router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await login({ email, password });
      const roles: string[] = Array.isArray(res?.user?.roles) ? res.user.roles : [];
      if (roles.includes('SUPER_ADMIN')) {
        toast.error('Super Administrators cannot log in here. Please use /super-admin/login.');
        setLoading(false);
        return;
      }
      setSession(res.accessToken, res.refreshToken, res.user);
      router.replace('/dashboard');
    } catch (e: any) {
      const err = e?.response?.data?.error;
      const details = Array.isArray(err?.details) ? err.details : [];
      const fieldHint = details
        .map((d: any) => {
          const path = Array.isArray(d?.path) ? d.path.join('.') : '';
          if (path === 'password' && d?.code === 'too_small') return 'Password must be at least 6 characters';
          if (path === 'email') return 'Enter a valid email address';
          return d?.message;
        })
        .filter(Boolean)
        .join('. ');
      const message =
        fieldHint ||
        err?.message ||
        e?.response?.data?.message ||
        e?.message ||
        'Login failed';
      toast.error(message === 'Invalid payload' ? 'Check your email and password and try again.' : message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const { authUrl } = await getGoogleAuthUrl();
      window.location.href = authUrl;
    } catch (e: any) {
      const message =
        e?.response?.data?.error?.message ??
        e?.response?.data?.message ??
        e?.message ??
        'Google login failed';
      toast.error(message);
      setGoogleLoading(false);
    }
  };

  return (
    <div className="relative grid min-h-screen grid-cols-1 bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      {/* Auth column */}
      <div className="relative flex flex-col px-6 py-8 sm:px-10 lg:px-16">
        <div className="flex items-center gap-2.5">
          <BrandTile size={32} />
          <span className="relative block h-[16px] w-[62px]">
            <Image src="/brand/h-black.png" alt="Zaam" fill sizes="62px" className="object-contain object-left dark:hidden" priority />
            <Image src="/brand/h-white.png" alt="" fill sizes="62px" className="hidden object-contain object-left dark:block" priority />
          </span>
        </div>

        <div className="flex flex-1 items-center">
          <div className="mx-auto w-full max-w-[380px] animate-fade-in py-12">
            <h1 className="text-[30px] font-semibold leading-tight tracking-tight">Welcome back</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">Sign in to run your operations from one place.</p>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="mt-8 flex h-10 w-full items-center justify-center gap-2.5 rounded-[10px] border border-input bg-card text-sm font-medium shadow-xs transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {googleLoading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
                  <span>Connecting…</span>
                </>
              ) : (
                <>
                  <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden>
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              or sign in with email
              <div className="h-px flex-1 bg-border" />
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-[13px] font-medium">Work email</label>
                <input
                  id="email"
                  className="input h-10"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-[13px] font-medium">Password</label>
                <div className="relative">
                  <input
                    id="password"
                    className="input h-10 pr-10"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition hover:text-foreground"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button className="btn btn-primary mt-2 h-10 w-full text-[14px]" disabled={loading}>
                {loading ? 'Signing in…' : (
                  <>
                    Sign in <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} Zaam Group · Secure single sign-on</p>
      </div>

      {/* Brand panel */}
      <div className="relative m-3 ml-0 hidden overflow-hidden rounded-[20px] bg-[#0B0D14] text-white lg:block">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse 80% 70% at 60% 40%, black 30%, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 60% 40%, black 30%, transparent 75%)'
          }}
        />
        <div aria-hidden className="absolute -right-24 -top-32 h-[520px] w-[520px] rounded-full bg-zaam-500/40 blur-[120px]" />
        <div aria-hidden className="absolute -bottom-40 left-10 h-[380px] w-[380px] rounded-full bg-cyan-400/20 blur-[120px]" />

        <div className="relative flex h-full flex-col justify-between p-12 xl:p-14">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/70 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            All systems operational
          </div>

          {/* Product glimpse */}
          <div className="relative mx-auto w-full max-w-[480px]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-white/50">Revenue · last 30 days</div>
                  <div className="mt-1 font-display text-3xl font-semibold tracking-tight">£248,960</div>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300">+12.4%</span>
              </div>
              <svg viewBox="0 0 400 110" className="mt-4 h-[110px] w-full" aria-hidden>
                <defs>
                  <linearGradient id="lg-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#7489F8" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#7489F8" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M0 88 C40 80 60 92 95 70 S150 64 185 52 S245 62 280 38 S350 30 400 14 L400 110 L0 110Z" fill="url(#lg-fill)" />
                <path d="M0 88 C40 80 60 92 95 70 S150 64 185 52 S245 62 280 38 S350 30 400 14" fill="none" stroke="#8EA0FF" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
            <div className="absolute -bottom-8 -left-8 w-[210px] rounded-xl border border-white/10 bg-[#141826]/90 p-4 shadow-2xl backdrop-blur-md">
              <div className="text-xs text-white/50">Orders to fulfil</div>
              <div className="mt-1 flex items-end justify-between">
                <span className="font-display text-2xl font-semibold">184</span>
                <span className="text-xs text-white/50">across 3 warehouses</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-zaam-400 to-cyan-300" />
              </div>
            </div>
            <div className="absolute -right-6 -top-7 rounded-xl border border-white/10 bg-[#141826]/90 px-4 py-3 shadow-2xl backdrop-blur-md">
              <div className="text-xs text-white/50">Low stock alerts</div>
              <div className="mt-0.5 font-display text-xl font-semibold text-amber-300">7 SKUs</div>
            </div>
          </div>

          <div>
            <h2 className="max-w-md font-display text-[34px] font-semibold leading-[1.1] tracking-tight">
              One workspace for every part of the business.
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/60">
              Catalog, inventory, orders, finance, people and growth — connected, live and a single click apart.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}


