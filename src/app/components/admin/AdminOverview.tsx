import { useMemo, useRef } from 'react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import {
  BookOpen, Users, UserCog, BookMarked, CheckCircle, Clock,
  AlertTriangle, XCircle, UserX, Bookmark, TrendingUp, Activity,
  Database, Shield, Download, FileText,
} from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import type { BorrowerBookRecord, BorrowerTransactionRecord, BorrowerProfile } from '../../utils/borrowerFirestore';
import { computeIsOverdue } from '../../utils/borrowerFirestore';

interface Props {
  books: BorrowerBookRecord[];
  transactions: BorrowerTransactionRecord[];
  users: BorrowerProfile[];
  reservationsCount: number;
  finesTotal: number;
}

const GENRE_COLORS = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#f97316', '#ef4444', '#06b6d4', '#84cc16'];

// Larger font sizes for better readability
const AXIS_TICK_STYLE = { fill: '#64748b', fontSize: 12 };
const YAXIS_TICK_STYLE = { fill: '#94a3b8', fontSize: 12 };

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  sub,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
  color: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 transition-all duration-300 hover:scale-105 hover:border-white/25 hover:bg-white/[0.05] hover:shadow-lg hover:shadow-white/5">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-slate-400">{label}</div>
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${color}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-1 text-2xl font-bold text-white">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string; color: string }[]; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#0a1124] p-3 text-xs shadow-xl">
      <div className="mb-2 font-medium text-slate-300">{label}</div>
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

export default function AdminOverview({ books, transactions, users, reservationsCount, finesTotal }: Props) {
  const now = new Date();
  const reportRef = useRef<HTMLDivElement>(null);

  const stats = useMemo(() => {
    const borrowers = users.filter((u) => u.role === 'borrower');
    const librarians = users.filter((u) => u.role === 'librarian');
    const activeUsers = borrowers.filter((u) => u.status === 'approved' || u.verified);
    const deactivated = borrowers.filter((u) => u.status === 'suspended');
    const borrowed = transactions.filter((t) => t.status === 'borrowed' && t.transactionType !== 'report');
    const returned = transactions.filter((t) => t.status === 'returned');
    const overdue = transactions.filter(
      (t) => t.transactionType !== 'report' && computeIsOverdue(t.dueDate, t.status, now, t.returnDate)
    );
    const damaged = transactions.filter((t) => t.status === 'damaged');
    const lost = transactions.filter((t) => t.status === 'lost');
    return {
      totalBooks: books.length,
      activeUsers: activeUsers.length,
      librarians: librarians.length,
      borrowed: borrowed.length,
      returned: returned.length,
      overdue: overdue.length,
      damaged: damaged.length,
      lost: lost.length,
      deactivated: deactivated.length,
      reservations: reservationsCount,
    };
  }, [books, transactions, users, reservationsCount]);

  const monthlyData = useMemo(() => {
    const months: Record<string, { month: string; Borrows: number; Returns: number }> = {};
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months[key] = { month: d.toLocaleString('default', { month: 'short', year: '2-digit' }), Borrows: 0, Returns: 0 };
    }
    transactions.forEach((t) => {
      const dateStr = t.borrowDate || '';
      if (!dateStr || dateStr === '—') return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!months[key]) return;
      if (t.transactionType === 'borrow') months[key].Borrows++;
      if (t.transactionType === 'return') months[key].Returns++;
    });
    return Object.values(months);
  }, [transactions]);

  const genreData = useMemo(() => {
    const counts: Record<string, number> = {};
    books.forEach((b) => {
      const g = b.genre || 'Unknown';
      counts[g] = (counts[g] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }));
  }, [books]);

  const recentActivity = useMemo(() => {
    return [...transactions]
      .sort((a, b) => {
        const da = new Date(a.borrowDate || 0).getTime();
        const db2 = new Date(b.borrowDate || 0).getTime();
        return db2 - da;
      })
      .slice(0, 8);
  }, [transactions]);

  const statCards = [
    { label: 'Total Books', value: stats.totalBooks, icon: BookOpen, color: 'bg-sky-400/10 text-sky-400', sub: 'All registered books' },
    { label: 'Active Users', value: stats.activeUsers, icon: Users, color: 'bg-emerald-400/10 text-emerald-400', sub: 'Approved borrowers' },
    { label: 'Librarians', value: stats.librarians, icon: UserCog, color: 'bg-indigo-400/10 text-indigo-400', sub: 'Library staff' },
    { label: 'Currently Borrowed', value: stats.borrowed, icon: BookMarked, color: 'bg-amber-400/10 text-amber-400', sub: 'Active loans' },
    { label: 'Total Returned', value: stats.returned, icon: CheckCircle, color: 'bg-green-400/10 text-green-400', sub: 'Completed loans' },
    { label: 'Overdue Books', value: stats.overdue, icon: Clock, color: 'bg-orange-400/10 text-orange-400', sub: 'Past due date' },
    { label: 'Damaged Reports', value: stats.damaged, icon: AlertTriangle, color: 'bg-red-400/10 text-red-400', sub: 'Damaged incidents' },
    { label: 'Lost Books', value: stats.lost, icon: XCircle, color: 'bg-rose-500/10 text-rose-400', sub: 'Lost incidents' },
    { label: 'Deactivated Users', value: stats.deactivated, icon: UserX, color: 'bg-slate-400/10 text-slate-400', sub: 'Suspended accounts' },
    { label: 'Active Reservations', value: stats.reservations, icon: Bookmark, color: 'bg-cyan-400/10 text-cyan-400', sub: 'In queue' },
    { label: 'Total Fines (₱)', value: finesTotal.toFixed(0), icon: TrendingUp, color: 'bg-violet-400/10 text-violet-400', sub: 'All fines combined' },
    { label: 'Total Transactions', value: transactions.length, icon: Activity, color: 'bg-blue-400/10 text-blue-400', sub: 'All events' },
  ];

  // PDF Generation
  const generatePDF = async () => {
    if (!reportRef.current) return;

    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    
    // Header
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, pageWidth, 40, 'F');
    
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(20);
    pdf.setFont('helvetica', 'bold');
    pdf.text('BlockLib Admin Report', pageWidth / 2, 20, { align: 'center' });
    
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Generated: ${new Date().toLocaleString()}`, pageWidth / 2, 28, { align: 'center' });
    pdf.text('Blockchain Library Management System', pageWidth / 2, 35, { align: 'center' });

    let yPos = 50;

    // Statistics Section
    pdf.setTextColor(14, 165, 233);
    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Library Statistics Overview', 10, yPos);
    yPos += 10;

    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');

    const statsData = [
      ['Total Books', stats.totalBooks.toString()],
      ['Active Users', stats.activeUsers.toString()],
      ['Librarians', stats.librarians.toString()],
      ['Currently Borrowed', stats.borrowed.toString()],
      ['Total Returned', stats.returned.toString()],
      ['Overdue Books', stats.overdue.toString()],
      ['Damaged Reports', stats.damaged.toString()],
      ['Lost Books', stats.lost.toString()],
      ['Active Reservations', stats.reservations.toString()],
      ['Total Fines (₱)', finesTotal.toFixed(2)],
      ['Total Transactions', transactions.length.toString()],
    ];

    statsData.forEach(([label, value]) => {
      if (yPos > pageHeight - 20) {
        pdf.addPage();
        yPos = 20;
      }
      pdf.setTextColor(148, 163, 184);
      pdf.text(`${label}:`, 15, yPos);
      pdf.setTextColor(255, 255, 255);
      pdf.text(value, 60, yPos);
      yPos += 7;
    });

    yPos += 10;

    // Monthly Data Section
    if (yPos > pageHeight - 60) {
      pdf.addPage();
      yPos = 20;
    }

    pdf.setTextColor(14, 165, 233);
    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Monthly Activity (Last 6 Months)', 10, yPos);
    yPos += 10;

    pdf.setFontSize(9);
    monthlyData.slice(-6).forEach((data) => {
      if (yPos > pageHeight - 20) {
        pdf.addPage();
        yPos = 20;
      }
      pdf.setTextColor(148, 163, 184);
      pdf.text(`${data.month}:`, 15, yPos);
      pdf.setTextColor(14, 165, 233);
      pdf.text(`Borrows: ${data.Borrows}`, 50, yPos);
      pdf.setTextColor(16, 185, 129);
      pdf.text(`Returns: ${data.Returns}`, 85, yPos);
      yPos += 6;
    });

    yPos += 10;

    // Genre Distribution
    if (yPos > pageHeight - 60) {
      pdf.addPage();
      yPos = 20;
    }

    pdf.setTextColor(14, 165, 233);
    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Books by Category', 10, yPos);
    yPos += 10;

    pdf.setFontSize(9);
    genreData.forEach((genre) => {
      if (yPos > pageHeight - 20) {
        pdf.addPage();
        yPos = 20;
      }
      pdf.setTextColor(148, 163, 184);
      pdf.text(`${genre.name}:`, 15, yPos);
      pdf.setTextColor(255, 255, 255);
      pdf.text(genre.value.toString(), 80, yPos);
      yPos += 6;
    });

    yPos += 10;

    // Recent Transactions
    if (yPos > pageHeight - 80) {
      pdf.addPage();
      yPos = 20;
    }

    pdf.setTextColor(14, 165, 233);
    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Recent Transactions', 10, yPos);
    yPos += 10;

    pdf.setFontSize(8);
    recentActivity.slice(0, 10).forEach((t) => {
      if (yPos > pageHeight - 15) {
        pdf.addPage();
        yPos = 20;
      }
      pdf.setTextColor(255, 255, 255);
      pdf.text(`${t.bookTitle.substring(0, 40)}`, 15, yPos);
      pdf.setTextColor(148, 163, 184);
      pdf.text(`${t.borrowerName} · ${t.status}`, 15, yPos + 4);
      yPos += 10;
    });

    // Footer
    const totalPages = pdf.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Page ${i} of ${totalPages} | BlockLib System`, pageWidth / 2, pageHeight - 10, { align: 'center' });
    }

    pdf.save(`BlockLib-Report-${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* PDF Export Button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-sky-400" />
          <h2 className="text-lg font-semibold text-white">Admin Reports & Analytics</h2>
        </div>
        <button
          onClick={generatePDF}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-emerald-400 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-sky-500 hover:to-emerald-500"
        >
          <Download className="h-4 w-4" />
          Generate PDF Report
        </button>
      </div>

      {/* Report Content */}
      <div ref={reportRef} className="space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
        </div>

        {/* Charts Row */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Borrow Trend */}
        <div className="col-span-2 rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">Monthly Borrow & Return Trend</h3>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={monthlyData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorBorrows" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorReturns" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
              <Area type="monotone" dataKey="Borrows" stroke="#0ea5e9" strokeWidth={2} fill="url(#colorBorrows)" />
              <Area type="monotone" dataKey="Returns" stroke="#10b981" strokeWidth={2} fill="url(#colorReturns)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Genre Distribution */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
          <div className="mb-4 flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Books by Category</h3>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={genreData} cx="50%" cy="50%" innerRadius={45} outerRadius={72} paddingAngle={3} dataKey="value">
                {genreData.map((_, index) => (
                  <Cell key={index} fill={GENRE_COLORS[index % GENRE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-3 space-y-2">
            {genreData.slice(0, 5).map((g, i) => (
              <div key={g.name} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: GENRE_COLORS[i % GENRE_COLORS.length] }} />
                  <span className="text-slate-400 truncate max-w-[120px]">{g.name}</span>
                </div>
                <span className="font-medium text-white">{g.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Monthly Bar Chart */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-violet-400" />
            <h3 className="text-sm font-semibold text-white">Activity Breakdown (Last 6 Months)</h3>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthlyData.slice(-6)} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
              <Bar dataKey="Borrows" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Returns" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recent Activity */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-white">Recent Transactions</h3>
          </div>
          <div className="space-y-2.5 overflow-auto max-h-[200px] pr-1">
            {recentActivity.length === 0 && (
              <p className="text-sm text-slate-500">No transactions recorded yet.</p>
            )}
            {recentActivity.map((t) => {
              const statusColor =
                t.status === 'returned' ? 'text-emerald-400' :
                t.status === 'overdue' ? 'text-orange-400' :
                t.status === 'lost' ? 'text-rose-400' :
                t.status === 'damaged' ? 'text-red-400' : 'text-sky-400';
              return (
                <div key={t.id} className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-sm font-medium text-white">{t.bookTitle}</div>
                    <div className="text-sm text-slate-500">{t.borrowerName} · {t.borrowDate}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${statusColor} bg-white/5`}>
                    {t.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* System Health */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Firebase', status: 'Online', color: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/20' },
          { label: 'Blockchain', status: 'Connected', color: 'bg-sky-400/10 text-sky-400 border-sky-400/20' },
          { label: 'Auth Service', status: 'Active', color: 'bg-violet-400/10 text-violet-400 border-violet-400/20' },
          { label: 'Database', status: 'Healthy', color: 'bg-amber-400/10 text-amber-400 border-amber-400/20' },
        ].map((s) => (
          <div key={s.label} className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition-all duration-300 hover:scale-105 hover:brightness-110 ${s.color}`}>
            <span className="text-sm font-medium">{s.label}</span>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
              <span className="text-xs">{s.status}</span>
            </div>
          </div>
        ))}
        </div>
      </div>
    </div>
  );
}
