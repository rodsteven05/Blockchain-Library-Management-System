import { useState } from 'react';
import { seedLibrarianAccount } from '../utils/seedLibrarian';
import { Wrench, CheckCircle, AlertCircle, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';

export default function SetupLibrarian() {
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSetup = async () => {
    setLoading(true);
    const res = await seedLibrarianAccount();
    setResult(res);
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#060b18] p-6 text-white sm:p-8 lg:p-10">
      <div className="mx-auto max-w-[600px]">
        <div className="rounded-[28px] border border-white/10 bg-[#0a1124] p-8 shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/10">
              <Wrench className="h-6 w-6 text-sky-300" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-white">Librarian Setup</h1>
              <p className="text-sm text-slate-400">Initialize the default librarian account</p>
            </div>
          </div>

          <div className="mb-6 rounded-2xl border border-indigo-400/20 bg-indigo-400/10 p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-6 w-6 items-center justify-center rounded bg-transparent p-0.5 flex-shrink-0">
                <img src="/B-LMS Logo.png" alt="BlockLib" className="h-full w-full object-contain drop-shadow-lg rounded-md" style={{imageRendering: 'auto', WebkitFontSmoothing: 'antialiased'}} />
              </div>
              <div className="text-sm text-indigo-100">
                <p className="font-medium">This will create:</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-indigo-200/80">
                  <li>Email: <code className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-xs">librarian@library.com</code></li>
                  <li>Password: <code className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-xs">LibraryAdmin123!</code></li>
                  <li>Role: Librarian</li>
                </ul>
              </div>
            </div>
          </div>

          <button
            onClick={handleSetup}
            disabled={loading}
            className="w-full rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-violet-500 px-4 py-3 font-medium text-white shadow-lg shadow-blue-500/25 transition hover:from-sky-400 hover:via-blue-400 hover:to-violet-400 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading ? 'Setting up...' : 'Create Librarian Account'}
          </button>

          {result && (
            <div className={`mt-5 rounded-2xl border p-4 ${result.success ? 'border-emerald-400/20 bg-emerald-400/10' : 'border-rose-400/20 bg-rose-400/10'}`}>
              <div className="flex items-start gap-3">
                {result.success ? (
                  <CheckCircle className="mt-0.5 h-5 w-5 text-emerald-400" />
                ) : (
                  <AlertCircle className="mt-0.5 h-5 w-5 text-rose-400" />
                )}
                <p className={`text-sm ${result.success ? 'text-emerald-100' : 'text-rose-100'}`}>
                  {result.message}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-400">
            <ArrowLeft className="h-4 w-4" />
            <Link to="/" className="font-medium text-sky-400 hover:text-sky-300">
              Back to Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
