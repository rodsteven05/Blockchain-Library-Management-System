import { useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { useAuth } from '../utils/authContext';
import {
  BookOpen,
  Lock,
  Mail,
  Shield,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
  Database,
  Activity,
} from 'lucide-react';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await login(email, password, 'admin');

      if (!result.success) {
        setError(result.error || 'Invalid admin credentials or you do not have admin privileges.');
        return;
      }

      navigate('/admin/dashboard', { replace: true });
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b18] p-6 text-white sm:p-8 lg:p-10">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1180px] overflow-hidden rounded-[30px] border border-white/10 bg-[#08101f] shadow-[0_24px_80px_rgba(0,0,0,0.42)] lg:grid-cols-[52%_48%]">
        {/* Left panel */}
        <section className="relative overflow-hidden bg-slate-900">
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{
              backgroundImage:
                "linear-gradient(rgba(6,11,24,0.50), rgba(6,11,24,0.82)), url('https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=1600&q=80')",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#060b18]/10 via-[#060b18]/30 to-[#060b18]/82" />
          <div className="absolute inset-0 bg-gradient-to-tr from-amber-900/10 via-transparent to-transparent" />

          <div className="relative z-10 flex h-full flex-col p-7 sm:p-8 lg:p-10">
            <div className="flex items-start justify-between">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/20 bg-amber-400/10">
                <Shield className="h-8 w-8 text-amber-300" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs text-white/90">
                <ShieldCheck className="h-4 w-4 text-amber-300" />
                Admin Access
              </div>
            </div>

            <div className="mt-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/15 bg-amber-400/10 px-4 py-2 text-xs font-medium tracking-[0.22em] text-amber-200/85">
                <Shield className="h-4 w-4 text-amber-300" />
                System Administration
              </div>
            </div>

            <div className="flex-1" />

            <div className="mt-10">
              <div className="grid gap-4 sm:grid-cols-2 sm:max-w-2xl">
                <div className="rounded-2xl border border-white/10 bg-white/8 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.18)] backdrop-blur-md">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <Database className="h-4 w-4 text-amber-400" />
                    Full system control
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/70">
                    Manage users, librarians, books, and inventory with complete oversight.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/8 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.18)] backdrop-blur-md">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <Activity className="h-4 w-4 text-sky-400" />
                    Blockchain audit trail
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/70">
                    View immutable transaction logs and verify blockchain records in real time.
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-8 text-xs uppercase tracking-[0.35em] text-white/45">
              Blockchain Library Management System — Admin Portal
            </p>
          </div>
        </section>

        {/* Right panel */}
        <section className="flex items-center justify-center bg-[#08101f] p-5 sm:p-7 lg:p-8">
          <div className="w-full max-w-lg rounded-[28px] border border-white/10 bg-[#0a1124] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.28)] sm:p-7 lg:p-8">
            <div className="mb-7">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/15 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-100">
                <Shield className="h-4 w-4 text-amber-300" />
                Administrator access only
              </div>
              <h2 className="text-[2rem] font-semibold tracking-tight text-white">Admin Sign In</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Enter your admin credentials to access the control panel.
              </p>
            </div>

            {error && (
              <div className="mb-5 rounded-2xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-100">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@library.com"
                    className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-3 pl-10 pr-4 text-white outline-none transition placeholder:text-slate-500 focus:border-amber-400/60 focus:ring-4 focus:ring-amber-400/10"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-100">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 transition-colors hover:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-3 pl-10 pr-12 text-white outline-none transition placeholder:text-slate-500 focus:border-amber-400/60 focus:ring-4 focus:ring-amber-400/10"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 px-4 py-3 font-medium text-white shadow-lg shadow-amber-500/25 transition hover:from-amber-400 hover:via-orange-400 hover:to-red-400 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? 'Signing in...' : 'Access Admin Panel'}
                {!loading && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-slate-400">
              <span>Not an admin? </span>
              <Link to="/" className="font-medium text-sky-400 hover:text-sky-300">
                Back to main login
              </Link>
            </div>

            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-3">
              <BookOpen className="h-4 w-4 shrink-0 text-slate-500" />
              <p className="text-xs leading-5 text-slate-500">
                Admin accounts must be provisioned directly in the system. Contact your system administrator if you need access.
              </p>
            </div>

            <p className="mt-4 text-center text-xs uppercase tracking-[0.22em] text-slate-600">
              Secured with blockchain technology
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
