import { useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { useAuth } from '../utils/authContext';
import { BookOpen, Lock, Mail, UserCircle, ArrowRight, ShieldCheck, Sparkles, Eye, EyeOff, XCircle } from 'lucide-react';
import { isDnscEmail, DNSC_EMAIL_ERROR } from '../utils/validation';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'librarian' | 'borrower'>('borrower');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (role === 'borrower' && !isDnscEmail(email)) {
      setError(DNSC_EMAIL_ERROR);
      setLoading(false);
      return;
    }

    try {
      const result = await login(email, password, role);

      if (!result.success) {
        setError(result.error || 'Login failed. Please try again.');
        return;
      }

      navigate(role === 'librarian' ? '/librarian' : '/borrower', { replace: true });
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const success = await loginWithGoogle(role);
      if (!success) {
        setError(
          role === 'borrower'
            ? DNSC_EMAIL_ERROR
            : 'Google sign-in is not available for librarian access. Please use email and password.'
        );
        return;
      }
      navigate(role === 'librarian' ? '/librarian' : '/borrower', { replace: true });
    } catch {
      setError('Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b18] p-6 text-white sm:p-8 lg:p-10">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1180px] overflow-hidden rounded-[30px] border border-white/10 bg-[#08101f] shadow-[0_24px_80px_rgba(0,0,0,0.42)] lg:grid-cols-[52%_48%]">
        <section className="relative overflow-hidden bg-slate-900">
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{
              backgroundImage:
                "linear-gradient(rgba(6,11,24,0.46), rgba(6,11,24,0.78)), url('https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?auto=format&fit=crop&w=1600&q=80')",
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#060b18]/10 via-[#060b18]/30 to-[#060b18]/82" />

          <div className="relative z-10 flex h-full flex-col p-7 sm:p-8 lg:p-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-transparent p-1">
                  <img src="/B-LMS Logo.png" alt="BlockLib" className="h-full w-full object-contain drop-shadow-lg rounded-xl" style={{imageRendering: 'auto', WebkitFontSmoothing: 'antialiased'}} />
                </div>
                <div>
                  <h1 className="bg-gradient-to-r from-cyan-300 to-emerald-300 bg-clip-text text-xl font-bold text-transparent">BlockLib</h1>
                  <p className="text-xs text-slate-400">Library Management System</p>
                </div>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs text-white/90">
                <ShieldCheck className="h-4 w-4 text-sky-300" />
                Blockchain secured
              </div>
            </div>

            <div className="mt-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-xs font-medium tracking-[0.22em] text-white/85">
                <Sparkles className="h-4 w-4 text-sky-300" />
                Library Portal
              </div>
            </div>

            <div className="flex-1" />

            <div className="mt-10">
              <div className="grid gap-4 sm:grid-cols-2 sm:max-w-2xl">
                <div className="rounded-2xl border border-white/10 bg-white/8 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.18)] backdrop-blur-md">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                    Smart borrowing
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/70">
                    Track books, due dates, and return history in one place.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/8 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.18)] backdrop-blur-md">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
                    Secure workflow
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/70">
                    Role-based dashboards designed for clarity and control.
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-8 text-xs uppercase tracking-[0.35em] text-white/45">
              Blockchain Library Management System
            </p>
          </div>
        </section>

        <section className="flex items-center justify-center bg-[#08101f] p-5 sm:p-7 lg:p-8">
          <div className="w-full max-w-lg rounded-[28px] border border-white/10 bg-[#0a1124] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.28)] sm:p-7 lg:p-8">
            <div className="mb-7">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-400/15 bg-sky-400/10 px-3 py-1.5 text-xs text-sky-100">
                <Lock className="h-4 w-4 text-sky-300" />
                Secure authentication
              </div>
              <h2 className="text-[2rem] font-semibold tracking-tight text-white">Sign in</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Select your role and continue to the dashboard.
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/15 px-4 py-3 text-sm">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <span className="font-medium text-rose-100">{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-100">Login As</label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => { setRole('borrower'); setEmailError(''); }}
                    className={`rounded-2xl border p-4 text-left transition duration-200 ${
                      role === 'borrower'
                        ? 'border-sky-400/60 bg-sky-400/10 ring-1 ring-sky-400/20'
                        : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                    }`}
                  >
                    <UserCircle className={`mb-3 h-8 w-8 ${role === 'borrower' ? 'text-sky-300' : 'text-slate-400'}`} />
                    <div className="text-sm font-medium text-white">Borrower</div>
                    <div className="mt-1 text-xs leading-5 text-slate-400">Borrow books and track activity</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setRole('librarian'); setEmailError(''); }}
                    className={`rounded-2xl border p-4 text-left transition duration-200 ${
                      role === 'librarian'
                        ? 'border-indigo-400/60 bg-indigo-400/10 ring-1 ring-indigo-400/20'
                        : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                    }`}
                  >
                    <BookOpen className={`mb-3 h-8 w-8 ${role === 'librarian' ? 'text-cyan-300' : 'text-slate-400'}`} />
                    <div className="text-sm font-medium text-white">Librarian</div>
                    <div className="mt-1 text-xs leading-5 text-slate-400">Manage books and transactions</div>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-100">Email Address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmail(val);
                      if (role === 'borrower' && val.includes('@')) {
                        setEmailError(isDnscEmail(val) ? '' : DNSC_EMAIL_ERROR);
                      } else {
                        setEmailError('');
                      }
                    }}
                    placeholder={role === 'librarian' ? 'librarian@library.com' : 'student@dnsc.edu.ph'}
                    className={`w-full rounded-2xl border bg-[#060b18] py-3 pl-10 pr-4 text-white outline-none transition placeholder:text-slate-500 focus:ring-4 ${
                      emailError
                        ? 'border-red-500/60 focus:border-red-500/60 focus:ring-red-500/10'
                        : 'border-white/10 focus:border-sky-400/60 focus:ring-sky-400/10'
                    }`}
                    required
                  />
                </div>
                {emailError && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-red-400">
                    <span className="font-medium">{emailError}</span>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-100">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 transition-colors hover:text-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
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
                    placeholder="Enter password"
                    className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-3 pl-10 pr-12 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-4 focus:ring-sky-400/10"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-violet-500 px-4 py-3 font-medium text-white shadow-lg shadow-blue-500/25 transition hover:from-sky-400 hover:via-blue-400 hover:to-violet-400 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? 'Signing in...' : 'Sign In'}
                {!loading && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-slate-500">or</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading || googleLoading}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-medium text-white transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              {googleLoading ? 'Signing in...' : 'Continue with Google'}
            </button>

            <div className="mt-6 text-center text-sm text-slate-400">
              <span>Don't have an account? </span>
              <Link to="/signup" className="font-medium text-sky-400 hover:text-sky-300">
                Sign up
              </Link>
            </div>

            <p className="mt-4 text-center text-xs uppercase tracking-[0.22em] text-slate-500">
              Secured with blockchain technology
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
