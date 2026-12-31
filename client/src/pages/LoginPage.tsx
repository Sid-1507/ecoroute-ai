import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, Route as RouteIcon, ShieldCheck, Truck, User } from 'lucide-react';
import { ApiError } from '../lib/api';
import { useAuth } from '../hooks/useAuth';

interface LocationState {
  from?: {
    pathname?: string;
  };
}

const DEMO_ACCOUNTS = [
  {
    label: 'Admin',
    email: 'admin@ecoroute.demo',
    access: 'Full fleet CRUD & delete',
    Icon: ShieldCheck,
  },
  {
    label: 'Dispatcher',
    email: 'dispatcher@ecoroute.demo',
    access: 'Create & edit vehicles',
    Icon: Truck,
  },
  {
    label: 'Driver',
    email: 'driver@ecoroute.demo',
    access: 'Read-only fleet & planner',
    Icon: User,
  },
] as const;

export function LoginPage() {
  const { user, isLoading, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectTo = (location.state as LocationState | null)?.from?.pathname ?? '/';

  if (!isLoading && user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const detailMsg = err.details?.[0]?.message;
        setError(detailMsg ? `${err.message}: ${detailMsg}` : err.message);
      } else {
        setError('Could not reach the API server. Make sure port 5000 is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(demoEmail, 'Demo@1234');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Demo sign-in failed. Confirm the API server is running.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen w-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-2"
      style={{ fontFamily: "'Outfit', sans-serif" }}
    >
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-white p-12">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-white/10 border border-white/15 rounded-xl">
            <RouteIcon className="w-6 h-6 text-emerald-400" strokeWidth={2.5} />
          </div>
          <span className="text-2xl font-bold tracking-tight">EcoRoute AI</span>
        </div>

        <div className="space-y-6 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-widest">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Chennai & Surat Dispatch Zones
          </div>
          <h1 className="text-4xl font-bold tracking-tight leading-tight">
            Lower distance, fleet spend, and tailpipe CO₂ on every run.
          </h1>
          <p className="text-slate-400 text-base leading-relaxed">
            Compare naive vs. optimized multi-stop routing across VIT Chennai and Surat Diamond
            Bourse with role-scoped fleet management backed by PostgreSQL.
          </p>
        </div>

        <div
          className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6 text-xs uppercase tracking-widest"
          style={{ fontFamily: "'JetBrains Mono', monospace" }}
        >
          <div>
            <p className="text-2xl font-bold text-white mb-1">2</p>
            <p className="text-slate-400">Active Hubs</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-white mb-1">30</p>
            <p className="text-slate-400">Delivery Nodes</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-emerald-400 mb-1">RBAC</p>
            <p className="text-slate-400">JWT Cookie Auth</p>
          </div>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-7 sm:p-8 space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 mb-1">
            <div className="p-2 bg-slate-900 rounded-lg text-white">
              <RouteIcon className="w-5 h-5" strokeWidth={2.5} />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">EcoRoute AI</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {mode === 'login' ? 'Sign in to Dispatch' : 'Create Driver Account'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Use your credentials or launch a 1-click demo role below.'
                : 'New accounts start with read-only driver permissions.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-all cursor-pointer ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold uppercase tracking-widest transition-all cursor-pointer ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@ecoroute.demo"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-widest mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 8 characters' : '••••••••'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {/* 1-Click Demo Roles */}
          <div className="pt-5 border-t border-slate-200 space-y-2.5">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest text-center">
              Quick Demo Access
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map(({ label, email: demoEmail, access, Icon }) => (
                <button
                  key={demoEmail}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(demoEmail)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-900 transition-all text-left disabled:opacity-60 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 text-slate-700" />
                    <div>
                      <p className="text-sm font-bold text-slate-900 leading-tight">{label}</p>
                      <p className="text-[11px] text-slate-500">{access}</p>
                    </div>
                  </div>
                  <span
                    className="text-[10px] font-bold text-slate-400 uppercase tracking-widest"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    Enter →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}