import { useState } from 'react';
import { useNavigate } from 'react-router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { BookOpen, Lock, Mail, ShieldCheck, Sparkles, UserCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { auth, db } from '../utils/firebase';
import { useAuth } from '../utils/authContext';
import { isDnscEmail, DNSC_EMAIL_ERROR } from '../utils/validation';

export default function Signup() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'librarian' | 'borrower'>('borrower');
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    const trimmedEmail = email.trim();
    const isValidLibrarian = role === 'librarian' && trimmedEmail.toLowerCase() === 'librarian@library.com';
    const isValidBorrower = role === 'borrower' && trimmedEmail.length > 0;

    if (!password.trim()) {
      setError('Password is required.');
      setLoading(false);
      return;
    }

    if (!isValidLibrarian && !isValidBorrower) {
      setError(role === 'librarian' ? 'Use librarian@library.com for librarian access.' : 'Enter a valid email address.');
      setLoading(false);
      return;
    }

    if (role === 'borrower' && !isDnscEmail(trimmedEmail)) {
      setError(DNSC_EMAIL_ERROR);
      setLoading(false);
      return;
    }

    try {
      const credentials = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      const profile = {
        uid: credentials.user.uid,
        email: trimmedEmail,
        role,
        displayName: trimmedEmail.split('@')[0],
        membershipId: credentials.user.uid.slice(0, 8).toUpperCase(),
        joinDate: new Date().toISOString().slice(0, 10),
        status: role === 'librarian' || isDnscEmail(trimmedEmail) ? 'approved' : 'pending',
        verified: role === 'librarian' || isDnscEmail(trimmedEmail),
        verifiedAt: role === 'librarian' || isDnscEmail(trimmedEmail) ? new Date().toISOString() : undefined,
      };

      await setDoc(doc(db, 'users', credentials.user.uid), {
        ...profile,
        createdAt: serverTimestamp(),
      });

      setSuccess('Account created successfully.');
      navigate(role === 'librarian' ? '/librarian' : '/borrower');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to create account with the provided credentials.');
    } finally {
      setLoading(false);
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
                    DNSC students
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/70">
                    Register with your @dnsc.edu.ph email to borrow books and track activity.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/8 p-4 shadow-[0_12px_30px_rgba(0,0,0,0.18)] backdrop-blur-md">
                  <div className="flex items-center gap-2 text-sm font-medium text-white">
                    <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
                    Librarian access
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/70">
                    Use librarian@library.com to access the management dashboard.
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
                Secure registration
              </div>
              <h2 className="text-[2rem] font-semibold tracking-tight text-white">Sign up</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Create your account to access the library system.
              </p>
            </div>

            {error && (
              <div className="mb-5 rounded-2xl border border-sky-400/20 bg-sky-400/10 px-4 py-3 text-sm text-sky-100">
                {error}
              </div>
            )}
            {success && (
              <div className="mb-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-100">Register As</label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => { setRole('borrower'); setError(''); setSuccess(''); setEmailError(''); if (email === 'librarian@library.com') setEmail(''); }}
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
                    onClick={() => { setRole('librarian'); setError(''); setSuccess(''); setEmailError(''); setEmail('librarian@library.com'); }}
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
                <label htmlFor="signup-email" className="mb-2 block text-sm font-semibold text-slate-100">Email Address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <input
                    id="signup-email"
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
                <label htmlFor="signup-password" className="mb-2 block text-sm font-semibold text-slate-100">Password</label>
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
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a password"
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
                {loading ? 'Creating account...' : 'Create Account'}
                {!loading && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-slate-400">
              <span>Already have an account? </span>
              <button type="button" onClick={() => navigate('/')} className="font-medium text-sky-400 hover:text-sky-300">
                Sign in
              </button>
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
