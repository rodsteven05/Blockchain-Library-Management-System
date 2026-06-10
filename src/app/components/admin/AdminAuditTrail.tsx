import { useState, useMemo, useEffect } from 'react';
import {
  Activity, Search, Download, ChevronDown, ChevronUp,
  ExternalLink, Shield, BookOpen, User, ArrowLeftRight,
  AlertTriangle, CheckCircle, Hash, Link2, Lock, Eye, EyeOff,
} from 'lucide-react';
import type { BorrowerTransactionRecord, BorrowerProfile } from '../../utils/borrowerFirestore';
import type { AuditLog } from '../../utils/adminFirestore';
import { LIBRARY_AUDIT_CONTRACT_ADDRESS, getNetworkHint } from '../../blockchain/contract';

interface Props {
  transactions: BorrowerTransactionRecord[];
  auditLogs: AuditLog[];
  users: BorrowerProfile[];
}

type SortField = 'timestamp' | 'user' | 'action';
type SortDir = 'asc' | 'desc';

const ACTION_TYPE_LABELS: Record<string, string> = {
  borrow: 'Borrow',
  return: 'Return',
  report: 'Report',
  book_added: 'Book Added',
  book_edited: 'Book Edited',
  book_deleted: 'Book Deleted',
  user_approved: 'User Approved',
  user_deactivated: 'Deactivated',
  user_reactivated: 'Reactivated',
  fine_paid: 'Fine Paid',
  reservation: 'Reservation',
  violation: 'Violation',
  admin_action: 'Admin Action',
  login: 'Login',
  logout: 'Logout',
};

const ACTION_COLORS: Record<string, string> = {
  borrow: 'bg-sky-400/10 text-sky-400 border-sky-400/20',
  return: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/20',
  report: 'bg-red-400/10 text-red-400 border-red-400/20',
  book_added: 'bg-indigo-400/10 text-indigo-400 border-indigo-400/20',
  user_deactivated: 'bg-orange-400/10 text-orange-400 border-orange-400/20',
  user_reactivated: 'bg-green-400/10 text-green-400 border-green-400/20',
  violation: 'bg-rose-400/10 text-rose-400 border-rose-400/20',
  admin_action: 'bg-amber-400/10 text-amber-400 border-amber-400/20',
  login: 'bg-violet-400/10 text-violet-400 border-violet-400/20',
};

function getActionIcon(type: string) {
  if (type === 'borrow') return <BookOpen className="h-3.5 w-3.5" />;
  if (type === 'return') return <CheckCircle className="h-3.5 w-3.5" />;
  if (type === 'report') return <AlertTriangle className="h-3.5 w-3.5" />;
  if (type === 'admin_action' || type === 'user_deactivated' || type === 'user_reactivated') return <Shield className="h-3.5 w-3.5" />;
  if (type === 'violation') return <AlertTriangle className="h-3.5 w-3.5" />;
  if (type === 'login' || type === 'logout') return <User className="h-3.5 w-3.5" />;
  return <Activity className="h-3.5 w-3.5" />;
}

function txToAuditEntry(t: BorrowerTransactionRecord): AuditLog {
  return {
    id: t.id,
    userId: t.borrowerId,
    userEmail: '',
    userName: t.borrowerName,
    userRole: 'borrower',
    action:
      t.transactionType === 'borrow'
        ? `Borrowed "${t.bookTitle}"`
        : t.transactionType === 'return'
        ? `Returned "${t.bookTitle}"`
        : `Reported ${t.issueType ?? 'issue'} on "${t.bookTitle}"`,
    actionType: t.transactionType === 'borrow' ? 'borrow' : t.transactionType === 'return' ? 'return' : 'report',
    resourceId: t.bookId,
    resourceName: t.bookTitle,
    timestamp: (() => {
      const d = new Date(t.borrowDate || Date.now());
      return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    })(),
    blockchainHash: t.blockchainHash,
    blockchainVerified: !!t.blockchainHash && t.blockchainHash.startsWith('0x'),
  };
}

const AUDIT_PASSWORD = 'Admin123@';
const STORAGE_KEY = 'audit_access_verified';

export default function AdminAuditTrail({ transactions, auditLogs, users: _users }: Props) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [sortField, setSortField] = useState<SortField>('timestamp');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  // Secure access state
  const [isVerified, setIsVerified] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);

  // Reset verification when leaving the audit trail page
  useEffect(() => {
    // Always require password when entering this page
    setIsVerified(false);
    
    // Cleanup: reset when unmounting (leaving the page)
    return () => {
      setIsVerified(false);
    };
  }, []);

  // Compute audit trail data (always run hooks, conditionally render)
  const combined = useMemo(() => {
    const fromTx: AuditLog[] = transactions.map(txToAuditEntry);
    const merged = [...auditLogs, ...fromTx];
    merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return merged;
  }, [transactions, auditLogs]);

  const filtered = useMemo(() => {
    let list = combined;
    if (filterType !== 'all') list = list.filter((l) => l.actionType === filterType);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (l) =>
          l.userName.toLowerCase().includes(q) ||
          l.userEmail.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          (l.resourceName ?? '').toLowerCase().includes(q) ||
          (l.blockchainHash ?? '').toLowerCase().includes(q)
      );
    }
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'timestamp') cmp = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      else if (sortField === 'user') cmp = a.userName.localeCompare(b.userName);
      else if (sortField === 'action') cmp = a.actionType.localeCompare(b.actionType);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [combined, filterType, search, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('desc'); }
    setPage(1);
  };

  const exportCSV = () => {
    const rows = [
      ['Timestamp', 'User', 'Role', 'Action', 'Resource', 'Blockchain Hash', 'Verified'],
      ...filtered.map((l) => [
        new Date(l.timestamp).toLocaleString(),
        l.userName,
        l.userRole,
        l.action,
        l.resourceName ?? '',
        l.blockchainHash ?? '',
        l.blockchainVerified ? 'Yes' : 'No',
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-trail-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVerify = () => {
    if (password === AUDIT_PASSWORD) {
      setIsVerified(true);
      setError('');
    } else {
      setError('Incorrect password. Please try again.');
    }
  };

  const handleCancel = () => {
    setPassword('');
    setError('');
    window.history.back();
  };

  const handleForgotPassword = () => {
    setShowForgotModal(true);
  };

  const SortIcon = ({ field }: { field: SortField }) =>
    sortField === field ? (
      sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
    ) : null;

  // Secure Access Modal (render first if not verified)
  if (!isVerified) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#08101f] p-8 shadow-[0_24px_80px_rgba(0,0,0,0.42)]">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-400/10">
              <Lock className="h-8 w-8 text-sky-400" />
            </div>
            <h2 className="text-xl font-bold text-white">Secure Access Required</h2>
            <p className="mt-2 text-sm text-slate-400">
              This audit trail contains sensitive blockchain transaction records.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-300">Enter Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(''); }}
                  onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
                  placeholder="Enter audit password"
                  className="w-full rounded-xl border border-white/10 bg-[#060b18] px-4 py-3 pr-12 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/10"
                />
                <button
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {error && (
                <p className="mt-2 flex items-center gap-1 text-xs text-red-400">
                  <AlertTriangle className="h-3 w-3" /> {error}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <button
                onClick={handleVerify}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-emerald-400 px-4 py-3 text-sm font-semibold text-white transition hover:from-sky-500 hover:to-emerald-500"
              >
                <Shield className="h-4 w-4" /> Verify Access
              </button>
              <button
                onClick={handleCancel}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300 transition hover:bg-white/[0.06]"
              >
                Cancel
              </button>
            </div>

            <div className="text-center">
              <button onClick={handleForgotPassword} className="text-xs text-sky-400 hover:text-sky-300 hover:underline">
                Forgot password?
              </button>
            </div>
          </div>
        </div>

        {showForgotModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0d1428] p-6">
              <h3 className="mb-4 text-lg font-semibold text-white">Password Recovery</h3>
              <p className="mb-4 text-sm text-slate-400">
                Please contact the system administrator to reset your audit trail access password.
              </p>
              <p className="mb-6 rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-400">
                Admin Email: librarian@library.com
              </p>
              <button
                onClick={() => setShowForgotModal(false)}
                className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/[0.06]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Main audit trail content (shown after verification)
  return (
    <div className="space-y-5">
      {/* Header controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by user, action, book, or hash…"
            className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/10"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => { setFilterType(e.target.value); setPage(1); }}
            className="rounded-2xl border border-white/10 bg-[#060b18] px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400/60"
          >
            <option value="all">All Actions</option>
            {Object.entries(ACTION_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <button
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/[0.06]"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Contract Info */}
      {LIBRARY_AUDIT_CONTRACT_ADDRESS && (
        <div className="flex flex-col gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
              <span className="text-xs text-slate-400">Smart Contract:</span>
              <span className="font-mono text-sm text-emerald-400">
                {LIBRARY_AUDIT_CONTRACT_ADDRESS.slice(0, 12)}...{LIBRARY_AUDIT_CONTRACT_ADDRESS.slice(-8)}
              </span>
              <span className="text-xs text-slate-500">({getNetworkHint()})</span>
            </div>
          </div>
          <a
            href={`https://sepolia.etherscan.io/address/${LIBRARY_AUDIT_CONTRACT_ADDRESS}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-400 transition hover:bg-emerald-400/20"
          >
            <ExternalLink className="h-3 w-3" />
            View on Etherscan
          </a>
        </div>
      )}

      {/* Count */}
      <div className="text-sm text-slate-500">
        {filtered.length} entries · Page {page} of {totalPages}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[800px] text-base">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.02]">
              <th
                className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
                onClick={() => handleSort('timestamp')}
              >
                <div className="flex items-center gap-1">Timestamp <SortIcon field="timestamp" /></div>
              </th>
              <th
                className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
                onClick={() => handleSort('user')}
              >
                <div className="flex items-center gap-1">User <SortIcon field="user" /></div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Role</th>
              <th
                className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
                onClick={() => handleSort('action')}
              >
                <div className="flex items-center gap-1">Action <SortIcon field="action" /></div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Resource</th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Blockchain</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {paginated.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">No audit entries found.</td>
              </tr>
            )}
            {paginated.map((log) => {
              const colorClass = ACTION_COLORS[log.actionType] ?? 'bg-slate-400/10 text-slate-400 border-slate-400/20';
              return (
                <tr key={log.id} className="transition hover:bg-white/[0.02]">
                  <td className="px-4 py-3 text-sm text-slate-400 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-base font-medium text-white">{log.userName || '—'}</div>
                    {log.userEmail && <div className="text-xs text-slate-500 truncate max-w-[160px]">{log.userEmail}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-sm capitalize text-slate-300">
                      {log.userRole}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-medium ${colorClass}`}>
                      {getActionIcon(log.actionType)}
                      {ACTION_TYPE_LABELS[log.actionType] ?? log.actionType}
                    </div>
                    <div className="mt-1 text-sm text-slate-500 max-w-[200px] truncate">{log.action}</div>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-400">{log.resourceName ?? '—'}</td>
                  <td className="px-4 py-3">
                    {log.blockchainHash ? (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <Hash className="h-3 w-3 text-sky-400 shrink-0" />
                          <span className="font-mono text-xs text-slate-400 truncate max-w-[120px]">
                            {log.blockchainHash.slice(0, 18)}…
                          </span>
                          <ArrowLeftRight className="h-3 w-3 text-slate-600 shrink-0" />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-semibold ${log.blockchainVerified ? 'text-emerald-400' : 'text-slate-500'}`}>
                            {log.blockchainVerified ? '✓ Verified' : 'Unverified'}
                          </span>
                          <a
                            href={`https://sepolia.etherscan.io/tx/${log.blockchainHash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[10px] text-sky-400 transition hover:bg-sky-400/20"
                            title="View transaction on Etherscan"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Etherscan
                          </a>
                        </div>
                      </div>
                    ) : (
                      <span className="text-sm text-slate-600">No hash</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="rounded-xl border border-white/10 px-3 py-1.5 text-sm text-slate-400 transition hover:border-white/20 hover:text-white disabled:opacity-40"
          >
            Previous
          </button>
          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            const start = Math.max(1, Math.min(page - 2, totalPages - 4));
            const pg = start + i;
            return (
              <button
                key={pg}
                onClick={() => setPage(pg)}
                className={`rounded-xl border px-3 py-1.5 text-sm transition ${pg === page ? 'border-sky-400/40 bg-sky-400/10 text-sky-300' : 'border-white/10 text-slate-400 hover:border-white/20 hover:text-white'}`}
              >
                {pg}
              </button>
            );
          })}
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="rounded-xl border border-white/10 px-3 py-1.5 text-sm text-slate-400 transition hover:border-white/20 hover:text-white disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-2xl border border-sky-400/10 bg-sky-400/5 px-4 py-3">
        <ExternalLink className="h-4 w-4 shrink-0 text-sky-400" />
        <p className="text-xs text-slate-400">
          Blockchain-verified entries have their transaction hashes stored immutably on-chain. Entries with <span className="text-sky-400">0x prefix</span> are blockchain-anchored.
        </p>
      </div>
    </div>
  );
}
