import { useMemo } from 'react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from 'recharts';
import { Package, AlertTriangle, BookOpen, CheckCircle, Clock, XCircle, Bookmark } from 'lucide-react';
import type { BorrowerBookRecord, BorrowerTransactionRecord, ReservationRecord } from '../../utils/borrowerFirestore';
import { computeIsOverdue } from '../../utils/borrowerFirestore';

interface Props {
  books: BorrowerBookRecord[];
  transactions: BorrowerTransactionRecord[];
  reservations: ReservationRecord[];
}

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string; color: string }[]; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#0a1124] p-3 text-xs shadow-xl">
      <div className="mb-1 font-medium text-slate-300">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-slate-400">{p.name}:</span>
          <span className="font-semibold text-white">{p.value}</span>
        </div>
      ))}
    </div>
  );
};

export default function AdminInventory({ books, transactions, reservations }: Props) {
  const now = new Date();

  const stats = useMemo(() => {
    const activeLoans = new Set<string>();
    const overdueSet = new Set<string>();
    const damagedSet = new Set<string>();
    const lostSet = new Set<string>();

    transactions.forEach((t) => {
      if (t.transactionType === 'report') {
        if (t.issueType === 'damaged') damagedSet.add(t.bookId);
        if (t.issueType === 'lost') lostSet.add(t.bookId);
        return;
      }
      if (t.status === 'borrowed' || t.status === 'overdue') {
        activeLoans.add(t.bookId);
        if (computeIsOverdue(t.dueDate, t.status, now, t.returnDate)) overdueSet.add(t.bookId);
      }
    });

    const activeReservations = reservations.filter((r) => r.status === 'active' || r.status === 'notified');
    const reservedSet = new Set(activeReservations.map((r) => r.bookId));
    const lowStock = books.filter((b) => b.availableCopies <= 1 && b.availableCopies > 0);
    const outOfStock = books.filter((b) => b.availableCopies === 0);

    return {
      available: books.filter((b) => b.availableCopies > 0).length,
      borrowed: activeLoans.size,
      overdue: overdueSet.size,
      damaged: damagedSet.size,
      lost: lostSet.size,
      reserved: reservedSet.size,
      lowStock: lowStock.length,
      outOfStock: outOfStock.length,
      lowStockBooks: lowStock,
      outOfStockBooks: outOfStock,
    };
  }, [books, transactions, reservations]);

  const pieData = useMemo(() => [
    { name: 'Available', value: stats.available, color: '#10b981' },
    { name: 'Borrowed', value: stats.borrowed, color: '#0ea5e9' },
    { name: 'Reserved', value: stats.reserved, color: '#8b5cf6' },
    { name: 'Overdue', value: stats.overdue, color: '#f59e0b' },
    { name: 'Damaged', value: stats.damaged, color: '#f97316' },
    { name: 'Lost', value: stats.lost, color: '#ef4444' },
  ].filter((d) => d.value > 0), [stats]);

  const genreAvailability = useMemo(() => {
    const map: Record<string, { genre: string; Available: number; Borrowed: number }> = {};
    books.forEach((b) => {
      const g = b.genre || 'Unknown';
      if (!map[g]) map[g] = { genre: g, Available: 0, Borrowed: 0 };
      map[g].Available += b.availableCopies;
      map[g].Borrowed += b.totalCopies - b.availableCopies;
    });
    return Object.values(map).sort((a, b) => (b.Available + b.Borrowed) - (a.Available + a.Borrowed)).slice(0, 8);
  }, [books]);

  const inventoryCards = [
    { label: 'Available Books', value: stats.available, icon: CheckCircle, color: 'text-emerald-400', bg: 'bg-emerald-400/10 border-emerald-400/20' },
    { label: 'Currently Borrowed', value: stats.borrowed, icon: BookOpen, color: 'text-sky-400', bg: 'bg-sky-400/10 border-sky-400/20' },
    { label: 'Overdue', value: stats.overdue, icon: Clock, color: 'text-orange-400', bg: 'bg-orange-400/10 border-orange-400/20' },
    { label: 'Reserved', value: stats.reserved, icon: Bookmark, color: 'text-violet-400', bg: 'bg-violet-400/10 border-violet-400/20' },
    { label: 'Damaged Reports', value: stats.damaged, icon: AlertTriangle, color: 'text-red-400', bg: 'bg-red-400/10 border-red-400/20' },
    { label: 'Lost Books', value: stats.lost, icon: XCircle, color: 'text-rose-400', bg: 'bg-rose-400/10 border-rose-400/20' },
    { label: 'Low Stock (≤1)', value: stats.lowStock, icon: Package, color: 'text-amber-400', bg: 'bg-amber-400/10 border-amber-400/20' },
    { label: 'Out of Stock', value: stats.outOfStock, icon: XCircle, color: 'text-slate-400', bg: 'bg-slate-400/10 border-slate-400/20' },
  ];

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {inventoryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`rounded-xl border p-3 transition-all duration-300 hover:scale-105 hover:border-white/30 hover:shadow-lg hover:shadow-white/5 ${card.bg}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
              <div className={`mt-1 text-xl font-bold ${card.color}`}>{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid gap-5 lg:grid-cols-5">
        {/* Pie */}
        <div className="col-span-2 rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
          <h3 className="mb-4 text-sm font-semibold text-white">Inventory Status Distribution</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {pieData.map((d) => (
              <div key={d.name} className="flex items-center gap-2 text-xs">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ background: d.color }} />
                <span className="text-slate-400 truncate">{d.name}</span>
                <span className="ml-auto font-semibold text-white">{d.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Genre Availability Bar */}
        <div className="col-span-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:scale-[1.02]">
          <h3 className="mb-4 text-sm font-semibold text-white">Availability by Genre</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={genreAvailability} layout="vertical" margin={{ top: 0, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis dataKey="genre" type="category" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={80} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
              <Bar dataKey="Available" fill="#10b981" radius={[0, 4, 4, 0]} />
              <Bar dataKey="Borrowed" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Low Stock & Out of Stock Alerts */}
      {(stats.lowStockBooks.length > 0 || stats.outOfStockBooks.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {stats.outOfStockBooks.length > 0 && (
            <div className="rounded-2xl border border-red-400/20 bg-red-400/5 p-5 transition-all duration-300 hover:scale-[1.02] hover:border-red-400/40 hover:shadow-lg hover:shadow-red-400/10">
              <div className="mb-3 flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-400" />
                <h3 className="text-sm font-semibold text-red-300">Out of Stock ({stats.outOfStockBooks.length})</h3>
              </div>
              <div className="space-y-2 max-h-40 overflow-auto pr-1">
                {stats.outOfStockBooks.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-xl border border-red-400/10 bg-red-400/5 px-3 py-2 transition-all duration-200 hover:scale-[1.02] hover:border-red-400/25 hover:bg-red-400/10">
                    <span className="truncate text-xs font-medium text-white max-w-[200px]">{b.title}</span>
                    <span className="text-[10px] font-bold text-red-400">0/{b.totalCopies}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {stats.lowStockBooks.length > 0 && (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-5 transition-all duration-300 hover:scale-[1.02] hover:border-amber-400/40 hover:shadow-lg hover:shadow-amber-400/10">
              <div className="mb-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-amber-300">Low Stock ({stats.lowStockBooks.length})</h3>
              </div>
              <div className="space-y-2 max-h-40 overflow-auto pr-1">
                {stats.lowStockBooks.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-xl border border-amber-400/10 bg-amber-400/5 px-3 py-2 transition-all duration-200 hover:scale-[1.02] hover:border-amber-400/25 hover:bg-amber-400/10">
                    <span className="truncate text-xs font-medium text-white max-w-[200px]">{b.title}</span>
                    <span className="text-[10px] font-bold text-amber-400">{b.availableCopies}/{b.totalCopies}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Inventory Table */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-white">Full Inventory ({books.length} titles)</h3>
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[700px] text-base">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02]">
                {['Title', 'Genre', 'Total Copies', 'Available', 'Status'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {books.map((book) => {
                const pct = book.totalCopies > 0 ? Math.min(100, Math.round((book.availableCopies / book.totalCopies) * 100)) : 0;
                const hasExcess = book.availableCopies > book.totalCopies;
                const barColor = hasExcess ? 'bg-sky-400' : pct === 0 ? 'bg-rose-500' : pct <= 25 ? 'bg-orange-500' : pct <= 60 ? 'bg-amber-400' : 'bg-emerald-500';
                return (
                  <tr key={book.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="max-w-[200px] truncate text-base font-medium text-white">{book.title}</div>
                      <div className="text-sm text-slate-500">{book.author}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-sm text-slate-300">{book.genre || '—'}</span>
                    </td>
                    <td className="px-4 py-3 text-base text-slate-300">{book.totalCopies}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 rounded-full bg-white/10">
                          <div className={`h-2 rounded-full ${barColor}`} style={{ width: `${Math.max(5, pct)}%` }} />
                        </div>
                        <span className={`text-base ${hasExcess ? 'text-sky-400' : 'text-white'}`}>{book.availableCopies}/{book.totalCopies}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {book.availableCopies === 0 ? (
                        <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-400">OUT OF STOCK</span>
                      ) : book.availableCopies <= 1 ? (
                        <span className="rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-400">LOW STOCK</span>
                      ) : hasExcess ? (
                        <span className="rounded-full border border-sky-400/30 bg-sky-400/15 px-2.5 py-1 text-xs font-bold text-sky-400">EXCESS</span>
                      ) : (
                        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-400">AVAILABLE</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
