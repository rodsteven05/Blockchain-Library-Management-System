import { useState, useMemo } from 'react';
import { Search, UserCheck, UserX, Eye, BookOpen, Activity, X, Download } from 'lucide-react';
import { toast } from 'sonner';
import type { BorrowerProfile, BorrowerBookRecord, BorrowerTransactionRecord } from '../../utils/borrowerFirestore';
import { updateUserStatusAdmin } from '../../utils/adminFirestore';
import type { UserProfile } from '../../utils/authContext';

interface Props {
  librarians: BorrowerProfile[];
  books: BorrowerBookRecord[];
  transactions: BorrowerTransactionRecord[];
  adminUser: UserProfile | null;
}

export default function AdminLibrarians({ librarians, books, transactions, adminUser }: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [detailLib, setDetailLib] = useState<BorrowerProfile | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const borrowMap = useMemo(() => {
    const map: Record<string, number> = {};
    transactions.forEach((t) => {
      if (t.transactionType === 'borrow') map[t.borrowerId] = (map[t.borrowerId] || 0) + 1;
    });
    return map;
  }, [transactions]);

  const booksByLibrarian = useMemo(() => {
    const map: Record<string, BorrowerBookRecord[]> = {};
    books.forEach((b) => {
      const libId = (b as BorrowerBookRecord & { addedByUid?: string }).addedByUid || 'unknown';
      if (!map[libId]) map[libId] = [];
      map[libId].push(b);
    });
    return map;
  }, [books]);

  const filtered = useMemo(() => {
    let list = [...librarians];
    if (statusFilter === 'active') list = list.filter((l) => l.status !== 'suspended');
    else if (statusFilter === 'suspended') list = list.filter((l) => l.status === 'suspended');
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (l) =>
          (l.displayName || '').toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          (l.membershipId || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [librarians, statusFilter, search]);

  const handleStatusChange = async (lib: BorrowerProfile, status: 'approved' | 'suspended') => {
    if (!adminUser) return;
    setActionLoading(lib.uid);
    try {
      await updateUserStatusAdmin({
        userId: lib.uid,
        status,
        adminId: adminUser.uid,
        adminName: adminUser.displayName || adminUser.email,
        targetUserName: lib.displayName || lib.email,
      });
      toast.success(`Librarian account ${status === 'suspended' ? 'deactivated' : 'reactivated'}.`);
    } catch {
      toast.error('Failed to update librarian status.');
    } finally {
      setActionLoading(null);
    }
  };

  const exportCSV = () => {
    const rows = [
      ['Name', 'Email', 'Membership ID', 'Status', 'Joined', 'Books Added', 'Managed Transactions'],
      ...filtered.map((l) => [
        l.displayName || '', l.email, l.membershipId || '', l.status || 'active',
        l.joinDate || '',
        String((booksByLibrarian[l.uid] || []).length),
        String(borrowMap[l.uid] || 0),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `librarians-${Date.now()}.csv`;
    a.click();
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search librarians by name, email, membership ID…"
            className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/10"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-2xl border border-white/10 bg-[#060b18] px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400/60"
          >
            <option value="all">All Librarians</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <button onClick={exportCSV} className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/[0.06]">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Librarians', value: librarians.length, color: 'text-indigo-400' },
          { label: 'Active', value: librarians.filter((l) => l.status !== 'suspended').length, color: 'text-emerald-400' },
          { label: 'Suspended', value: librarians.filter((l) => l.status === 'suspended').length, color: 'text-red-400' },
          { label: 'Total Books Added', value: books.length, color: 'text-sky-400' },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-all duration-300 hover:scale-105 hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
            <div className="text-sm text-slate-500">{s.label}</div>
            <div className={`mt-1 text-2xl font-bold ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="text-sm text-slate-500">{filtered.length} librarians found</div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[700px] text-base">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.02]">
              {['Librarian', 'Status', 'Joined', 'Books Added', 'Actions'].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="py-12 text-center text-slate-500">No librarians found.</td></tr>
            )}
            {filtered.map((lib) => {
              const booksAdded = (booksByLibrarian[lib.uid] || []).length;
              const isActive = lib.status !== 'suspended';
              const isLoading = actionLoading === lib.uid;
              return (
                <tr key={lib.uid} className="transition hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="text-base font-medium text-white">{lib.displayName || '(no name)'}</div>
                    <div className="text-sm text-slate-500 truncate max-w-[200px]">{lib.email}</div>
                    <div className="text-sm text-slate-600">{lib.membershipId}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isActive ? (
                      <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs font-bold text-emerald-400">ACTIVE</span>
                    ) : (
                      <span className="rounded-full border border-orange-400/20 bg-orange-400/10 px-2.5 py-1 text-xs font-bold text-orange-400">SUSPENDED</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-400">{lib.joinDate || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4 text-indigo-400" />
                      <span className="text-base font-medium text-white">{booksAdded > 0 ? booksAdded : books.length}</span>
                      <span className="text-sm text-slate-500">books</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button onClick={() => setDetailLib(lib)} className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 transition hover:bg-white/[0.08]">
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      {isActive ? (
                        <button onClick={() => handleStatusChange(lib, 'suspended')} disabled={isLoading} className="inline-flex items-center gap-1 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-1.5 text-sm text-red-300 transition hover:bg-red-400/15 disabled:opacity-50">
                          <UserX className="h-4 w-4" /> Suspend
                        </button>
                      ) : (
                        <button onClick={() => handleStatusChange(lib, 'approved')} disabled={isLoading} className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-sm text-emerald-300 transition hover:bg-emerald-400/15 disabled:opacity-50">
                          <UserCheck className="h-4 w-4" /> Reactivate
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

      {/* Total books note */}
      <div className="rounded-2xl border border-indigo-400/10 bg-indigo-400/5 px-4 py-3 flex items-center gap-2">
        <Activity className="h-4 w-4 text-indigo-400 shrink-0" />
        <p className="text-xs text-slate-400">
          All <strong className="text-white">{books.length}</strong> books in the system are managed by library staff. Book-level librarian attribution is available when books include an <code className="text-indigo-300">addedByUid</code> field.
        </p>
      </div>

      {/* Detail Modal */}
      {detailLib && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[24px] border border-white/10 bg-[#0a1124] p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Librarian Details</h3>
              <button onClick={() => setDetailLib(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              {[
                ['Name', detailLib.displayName || '—'],
                ['Email', detailLib.email],
                ['Membership ID', detailLib.membershipId || '—'],
                ['Status', detailLib.status === 'suspended' ? 'Suspended' : 'Active'],
                ['Joined', detailLib.joinDate || '—'],
                ['Books Managed', String(books.length)],
              ].map(([label, val]) => (
                <div key={label} className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-4 py-2.5 transition-all duration-300 hover:scale-[1.02] hover:border-white/20 hover:bg-white/[0.04] hover:shadow-md hover:shadow-white/5">
                  <span className="text-slate-400">{label}</span>
                  <span className="font-medium text-white">{val}</span>
                </div>
              ))}
            </div>
            <div className="mt-5">
              <div className="mb-2 text-xs font-semibold text-slate-400">Recent Books in System (last 5)</div>
              <div className="space-y-1.5">
                {books.slice(0, 5).map((b) => (
                  <div key={b.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    <span className="flex-1 truncate text-xs text-slate-300">{b.title}</span>
                    <span className="shrink-0 text-[10px] text-slate-500">{b.genre}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
