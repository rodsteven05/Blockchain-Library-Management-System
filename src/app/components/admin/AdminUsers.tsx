import { useState, useMemo } from 'react';
import { Search, UserX, UserCheck, AlertTriangle, ChevronDown, ChevronUp, X, Download, Eye } from 'lucide-react';
import { toast } from 'sonner';
import type { BorrowerProfile, BorrowerTransactionRecord, FineRecord } from '../../utils/borrowerFirestore';
import { computeIsOverdue } from '../../utils/borrowerFirestore';
import type { UserViolation } from '../../utils/adminFirestore';
import { addViolation, updateUserStatusAdmin } from '../../utils/adminFirestore';
import type { UserProfile } from '../../utils/authContext';

interface Props {
  users: BorrowerProfile[];
  transactions: BorrowerTransactionRecord[];
  violations: UserViolation[];
  fines: FineRecord[];
  adminUser: UserProfile | null;
}

type SortField = 'name' | 'email' | 'status' | 'violations' | 'joined';

function ViolationBadge({ count }: { count: number }) {
  if (count === 0) return <span className="text-sm text-slate-600">None</span>;
  const color = count >= 3 ? 'bg-red-500/15 text-red-400 border-red-500/30' : count === 2 ? 'bg-orange-400/15 text-orange-400 border-orange-400/30' : 'bg-yellow-400/15 text-yellow-400 border-yellow-400/30';
  return (
    <span className={`rounded-full border px-2.5 py-1 text-sm font-semibold ${color}`}>
      {count} {count >= 3 ? '⚠️' : ''}
    </span>
  );
}

export default function AdminUsers({ users, transactions, violations, fines, adminUser }: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [detailUser, setDetailUser] = useState<BorrowerProfile | null>(null);
  const [violationModal, setViolationModal] = useState<BorrowerProfile | null>(null);
  const [violationType, setViolationType] = useState<'lost' | 'damaged'>('lost');
  const [violationBook, setViolationBook] = useState('');
  const [violationNote, setViolationNote] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const PAGE_SIZE = 15;
  const now = new Date();

  const borrowers = useMemo(() => users.filter((u) => u.role === 'borrower'), [users]);

  const violationCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    violations.forEach((v) => { map[v.userId] = (map[v.userId] || 0) + 1; });
    return map;
  }, [violations]);

  const fineMap = useMemo(() => {
    const map: Record<string, number> = {};
    fines.forEach((f) => { map[f.borrowerId] = (map[f.borrowerId] || 0) + f.amount; });
    return map;
  }, [fines]);

  const txMap = useMemo(() => {
    const map: Record<string, BorrowerTransactionRecord[]> = {};
    transactions.forEach((t) => {
      if (!map[t.borrowerId]) map[t.borrowerId] = [];
      map[t.borrowerId].push(t);
    });
    return map;
  }, [transactions]);

  const filtered = useMemo(() => {
    let list = [...borrowers];
    if (statusFilter === 'active') list = list.filter((u) => u.status === 'approved' || u.verified);
    else if (statusFilter === 'suspended') list = list.filter((u) => u.status === 'suspended');
    else if (statusFilter === 'pending') list = list.filter((u) => u.status === 'pending');
    else if (statusFilter === 'flagged') list = list.filter((u) => (violationCountMap[u.uid] || 0) >= 3);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (u) =>
          (u.displayName || '').toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.membershipId || '').toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      const aViol = violationCountMap[a.uid] || 0;
      const bViol = violationCountMap[b.uid] || 0;
      let cmp = 0;
      if (sortField === 'name') cmp = (a.displayName || '').localeCompare(b.displayName || '');
      else if (sortField === 'email') cmp = a.email.localeCompare(b.email);
      else if (sortField === 'status') cmp = (a.status || '').localeCompare(b.status || '');
      else if (sortField === 'violations') cmp = aViol - bViol;
      else if (sortField === 'joined') cmp = (a.joinDate || '').localeCompare(b.joinDate || '');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [borrowers, statusFilter, search, sortField, sortDir, violationCountMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
    setPage(1);
  };

  const handleStatusChange = async (user: BorrowerProfile, newStatus: 'approved' | 'suspended') => {
    if (!adminUser) return;
    setActionLoading(user.uid);
    try {
      await updateUserStatusAdmin({
        userId: user.uid,
        status: newStatus,
        adminId: adminUser.uid,
        adminName: adminUser.displayName || adminUser.email,
        targetUserName: user.displayName || user.email,
      });
      toast.success(`User ${newStatus === 'suspended' ? 'deactivated' : 'reactivated'} successfully.`);
    } catch (e) {
      toast.error('Failed to update user status.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleAddViolation = async () => {
    if (!violationModal || !adminUser || !violationBook.trim()) {
      toast.error('Please enter the book title.');
      return;
    }
    setActionLoading(violationModal.uid);
    try {
      const count = await addViolation({
        userId: violationModal.uid,
        userName: violationModal.displayName || violationModal.email,
        userEmail: violationModal.email,
        bookId: 'manual',
        bookTitle: violationBook.trim(),
        violationType,
        adminNote: violationNote.trim() || undefined,
      });
      toast.success(`Violation recorded. Total violations: ${count}`);
      if (count >= 3) toast.warning(`User has reached ${count} violations. Account flagged.`);
      setViolationModal(null);
      setViolationBook('');
      setViolationNote('');
    } catch (e) {
      toast.error('Failed to record violation.');
    } finally {
      setActionLoading(null);
    }
  };

  const exportCSV = () => {
    const rows = [
      ['Name', 'Email', 'Membership ID', 'Status', 'Join Date', 'Violations', 'Total Fines'],
      ...filtered.map((u) => [
        u.displayName || '', u.email, u.membershipId || '', u.status || 'pending',
        u.joinDate || '', String(violationCountMap[u.uid] || 0), String(fineMap[u.uid] || 0),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `users-${Date.now()}.csv`;
    a.click();
  };

  const SortIcon = ({ field }: { field: SortField }) =>
    sortField === field ? (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : null;

  const statusBadge = (user: BorrowerProfile) => {
    const vCount = violationCountMap[user.uid] || 0;
    if (vCount >= 3) return <span className="rounded-full border border-red-500/30 bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-400">FLAGGED</span>;
    if (user.status === 'suspended') return <span className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2 py-0.5 text-[10px] font-bold text-orange-400">SUSPENDED</span>;
    if (user.status === 'approved' || user.verified) return <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">ACTIVE</span>;
    return <span className="rounded-full border border-slate-400/20 bg-slate-400/10 px-2 py-0.5 text-[10px] font-bold text-slate-400">PENDING</span>;
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search users by name, email, membership ID…" className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/10" />
        </div>
        <div className="flex items-center gap-2">
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-2xl border border-white/10 bg-[#060b18] px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400/60">
            <option value="all">All Users</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="pending">Pending</option>
            <option value="flagged">Flagged (3+ Violations)</option>
          </select>
          <button onClick={exportCSV} className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/[0.06]">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Borrowers', value: borrowers.length, color: 'text-indigo-400' },
          { label: 'Active', value: borrowers.filter((u) => u.status === 'approved' || u.verified).length, color: 'text-emerald-400' },
          { label: 'Suspended', value: borrowers.filter((u) => u.status === 'suspended').length, color: 'text-red-400' },
          { label: 'Flagged (3+)', value: borrowers.filter((u) => (violationCountMap[u.uid] || 0) >= 3).length, color: 'text-orange-400' },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-all duration-300 hover:scale-105 hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
            <div className="text-sm text-slate-500">{s.label}</div>
            <div className={`mt-1 text-2xl font-bold ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="text-sm text-slate-500">{filtered.length} borrowers · Page {page} of {totalPages}</div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[800px] text-base">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.02]">
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('name')}>
                <div className="flex items-center gap-1">Name <SortIcon field="name" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('status')}>
                <div className="flex items-center gap-1">Status <SortIcon field="status" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('violations')}>
                <div className="flex items-center gap-1">Violations <SortIcon field="violations" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('joined')}>
                <div className="flex items-center gap-1">Joined <SortIcon field="joined" /></div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Fines (₱)</th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {paginated.length === 0 && <tr><td colSpan={6} className="py-12 text-center text-slate-500">No users found.</td></tr>}
            {paginated.map((user) => {
              const vCount = violationCountMap[user.uid] || 0;
              const fineTotal = fineMap[user.uid] || 0;
              const isLoading = actionLoading === user.uid;
              return (
                <tr key={user.uid} className="transition hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="text-base font-medium text-white">{user.displayName || '(no name)'}</div>
                    <div className="text-sm text-slate-500 truncate max-w-[200px]">{user.email}</div>
                    <div className="text-sm text-slate-600">{user.membershipId}</div>
                  </td>
                  <td className="px-4 py-3">{statusBadge(user)}</td>
                  <td className="px-4 py-3">
                    <ViolationBadge count={vCount} />
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-400">{user.joinDate || '—'}</td>
                  <td className="px-4 py-3 text-base font-semibold text-red-400">{fineTotal > 0 ? `₱${fineTotal}` : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button onClick={() => setDetailUser(user)} className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 transition hover:bg-white/[0.08]">
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      <button onClick={() => setViolationModal(user)} className="inline-flex items-center gap-1 rounded-lg border border-orange-400/20 bg-orange-400/10 px-2.5 py-1 text-xs text-orange-300 transition hover:bg-orange-400/15">
                        <AlertTriangle className="h-3.5 w-3.5" /> Violation
                      </button>
                      {user.status === 'suspended' ? (
                        <button onClick={() => handleStatusChange(user, 'approved')} disabled={isLoading} className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300 transition hover:bg-emerald-400/15 disabled:opacity-50">
                          <UserCheck className="h-3.5 w-3.5" /> Reactivate
                        </button>
                      ) : (
                        <button onClick={() => handleStatusChange(user, 'suspended')} disabled={isLoading} className="inline-flex items-center gap-1 rounded-lg border border-red-400/20 bg-red-400/10 px-2.5 py-1 text-xs text-red-300 transition hover:bg-red-400/15 disabled:opacity-50">
                          <UserX className="h-3.5 w-3.5" /> Deactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="rounded-xl border border-white/10 px-3 py-1.5 text-sm text-slate-400 hover:text-white disabled:opacity-40">Previous</button>
          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => { const pg = Math.max(1, Math.min(page - 2, totalPages - 4)) + i; return (<button key={pg} onClick={() => setPage(pg)} className={`rounded-xl border px-3 py-1.5 text-sm ${pg === page ? 'border-sky-400/40 bg-sky-400/10 text-sky-300' : 'border-white/10 text-slate-400 hover:text-white'}`}>{pg}</button>); })}
          <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="rounded-xl border border-white/10 px-3 py-1.5 text-sm text-slate-400 hover:text-white disabled:opacity-40">Next</button>
        </div>
      )}

      {/* Detail Modal */}
      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-[24px] border border-white/10 bg-[#0a1124] p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">User Details</h3>
              <button onClick={() => setDetailUser(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-3 text-sm">
              {[
                ['Name', detailUser.displayName || '—'],
                ['Email', detailUser.email],
                ['Membership ID', detailUser.membershipId || '—'],
                ['Role', detailUser.role],
                ['Status', detailUser.status || 'pending'],
                ['Joined', detailUser.joinDate || '—'],
                ['Violations', String(violationCountMap[detailUser.uid] || 0)],
                ['Total Fines', `₱${fineMap[detailUser.uid] || 0}`],
              ].map(([label, val]) => (
                <div key={label} className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-4 py-2.5 transition-all duration-300 hover:scale-[1.02] hover:border-white/20 hover:bg-white/[0.04] hover:shadow-md hover:shadow-white/5">
                  <span className="text-slate-400">{label}</span>
                  <span className="font-medium text-white">{val}</span>
                </div>
              ))}
            </div>
            <div className="mt-5">
              <div className="mb-2 text-xs font-semibold text-slate-400">Transaction History ({(txMap[detailUser.uid] || []).length})</div>
              <div className="max-h-40 space-y-1.5 overflow-auto pr-1">
                {(txMap[detailUser.uid] || []).map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
                    <span className="truncate text-xs text-slate-300 max-w-[240px]">{t.bookTitle}</span>
                    <span className={`text-[10px] font-bold uppercase ${t.status === 'returned' ? 'text-emerald-400' : t.status === 'overdue' ? 'text-orange-400' : t.status === 'lost' ? 'text-rose-400' : 'text-sky-400'}`}>{t.status}</span>
                  </div>
                ))}
                {!(txMap[detailUser.uid] || []).length && <p className="text-xs text-slate-600">No transactions.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Violation Modal */}
      {violationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[24px] border border-white/10 bg-[#0a1124] p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Record Violation</h3>
              <button onClick={() => setViolationModal(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <div className="mb-4 rounded-xl border border-orange-400/20 bg-orange-400/10 px-4 py-3 text-sm text-orange-200">
              Recording violation for: <strong>{violationModal.displayName || violationModal.email}</strong>
              <br />Current violations: <strong>{violationCountMap[violationModal.uid] || 0}</strong>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-100">Violation Type</label>
                <div className="grid grid-cols-2 gap-3">
                  {(['lost', 'damaged'] as const).map((type) => (
                    <button key={type} type="button" onClick={() => setViolationType(type)} className={`rounded-2xl border p-3 text-left transition ${violationType === type ? 'border-orange-400/60 bg-orange-400/10 ring-1 ring-orange-400/20' : 'border-white/10 bg-white/[0.02] hover:border-white/20'}`}>
                      <div className="text-sm font-medium capitalize text-white">{type}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-100">Book Title</label>
                <input value={violationBook} onChange={(e) => setViolationBook(e.target.value)} placeholder="Enter book title" className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-2.5 px-4 text-sm text-white outline-none focus:border-orange-400/60 focus:ring-2 focus:ring-orange-400/10" />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-100">Admin Note (optional)</label>
                <textarea value={violationNote} onChange={(e) => setViolationNote(e.target.value)} placeholder="Add notes about this incident…" rows={2} className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-2.5 px-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-orange-400/60 focus:ring-2 focus:ring-orange-400/10" />
              </div>
              <button onClick={handleAddViolation} disabled={!!actionLoading} className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 py-3 text-sm font-semibold text-white transition hover:from-orange-400 hover:to-red-400 disabled:opacity-60">
                {actionLoading ? 'Recording…' : 'Record Violation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
