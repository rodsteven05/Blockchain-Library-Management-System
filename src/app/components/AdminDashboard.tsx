import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '../utils/authContext';
import {
  subscribeLibrarianData,
  type BorrowerBookRecord,
  type BorrowerTransactionRecord,
  type BorrowerProfile,
  type FineRecord,
  type ReservationRecord,
  computeIsOverdue,
} from '../utils/borrowerFirestore';
import {
  subscribeAdminNotifications,
  subscribeViolations,
  subscribeAuditLogs,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  subscribeAllFinesAdmin,
  subscribeAllReservationsAdmin,
  type AdminNotification,
  type AuditLog,
  type UserViolation,
} from '../utils/adminFirestore';
import AdminOverview from './admin/AdminOverview';
import AdminAuditTrail from './admin/AdminAuditTrail';
import AdminBooks from './admin/AdminBooks';
import AdminUsers from './admin/AdminUsers';
import AdminInventory from './admin/AdminInventory';
import AdminLibrarians from './admin/AdminLibrarians';
import {
  LayoutDashboard, Activity, BookOpen, Users, Package, UserCog,
  Bell, LogOut, Shield, Menu, X, ChevronRight, AlertTriangle,
  CheckCircle, Clock, BookMarked,
} from 'lucide-react';

type AdminTab = 'overview' | 'audit' | 'books' | 'users' | 'inventory' | 'librarians';

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ElementType }[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'audit', label: 'Audit Trail', icon: Activity },
  { id: 'books', label: 'Books', icon: BookOpen },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'librarians', label: 'Librarians', icon: UserCog },
];

function NotifIcon(type: AdminNotification['type']) {
  if (type === 'violation_limit') return <AlertTriangle className="h-4 w-4 text-orange-400" />;
  if (type === 'book_added') return <BookOpen className="h-4 w-4 text-indigo-400" />;
  if (type === 'overdue') return <Clock className="h-4 w-4 text-amber-400" />;
  if (type === 'deactivation') return <Shield className="h-4 w-4 text-red-400" />;
  if (type === 'damage_report' || type === 'lost_report') return <AlertTriangle className="h-4 w-4 text-red-400" />;
  return <Bell className="h-4 w-4 text-sky-400" />;
}

export default function AdminDashboard() {
  const { user, logout, loading } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showNotifications, setShowNotifications] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);

  const [books, setBooks] = useState<BorrowerBookRecord[]>([]);
  const [transactions, setTransactions] = useState<BorrowerTransactionRecord[]>([]);
  const [users, setUsers] = useState<BorrowerProfile[]>([]);
  const [fines, setFines] = useState<FineRecord[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [violations, setViolations] = useState<UserViolation[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      navigate('/admin', { replace: true });
    }
  }, [user, navigate, loading]);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;

    const unsubs: (() => void)[] = [];

    let dataLoaded = false;
    const checkLoaded = () => {
      if (!dataLoaded) { dataLoaded = true; setIsLoading(false); }
    };

    subscribeLibrarianData(
      (data) => { setBooks(data.books); setUsers(data.users); setTransactions(data.transactions); checkLoaded(); },
      (e) => { console.error('Admin data error:', e); checkLoaded(); }
    ).then((unsub) => unsubs.push(unsub));

    unsubs.push(subscribeAdminNotifications(setNotifications));
    unsubs.push(subscribeViolations(setViolations));
    unsubs.push(subscribeAuditLogs(setAuditLogs));
    unsubs.push(subscribeAllFinesAdmin(setFines));
    unsubs.push(subscribeAllReservationsAdmin(setReservations));

    const timer = setTimeout(() => setIsLoading(false), 5000);

    return () => {
      unsubs.forEach((u) => u());
      clearTimeout(timer);
    };
  }, [user]);

  const handleLogout = async () => {
    await logout();
    navigate('/admin', { replace: true });
  };

  const handleMarkRead = useCallback(async (id: string) => {
    try { await markAdminNotificationRead(id); } catch { }
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    try { await markAllAdminNotificationsRead(); toast.success('All notifications marked as read.'); } catch { }
  }, []);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);
  const librarians = useMemo(() => users.filter((u) => u.role === 'librarian'), [users]);
  const finesTotal = useMemo(() => fines.reduce((s, f) => s + f.amount, 0), [fines]);
  const reservationsCount = useMemo(() => reservations.filter((r) => r.status === 'active' || r.status === 'notified').length, [reservations]);

  const now = new Date();
  const overdueCount = useMemo(() =>
    transactions.filter((t) => t.transactionType !== 'report' && computeIsOverdue(t.dueDate, t.status, now, t.returnDate)).length,
    [transactions]
  );

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060b18]">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/20 bg-amber-400/10">
            <Shield className="h-8 w-8 animate-pulse text-amber-400" />
          </div>
          <div className="text-sm text-slate-400">Loading admin panel…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen bg-[#060b18] text-white">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-60' : 'w-16'} relative z-10 flex shrink-0 flex-col border-r border-white/10 bg-[#08101f]/95 backdrop-blur-sm transition-all duration-300`}>
        {/* Logo */}
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-transparent p-0.5">
            <img src="/B-LMS Logo.png" alt="BlockLib" className="h-full w-full object-contain drop-shadow-lg rounded-lg" style={{imageRendering: 'auto', WebkitFontSmoothing: 'antialiased'}} />
          </div>
          {sidebarOpen && (
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">Admin Panel</div>
              <div className="truncate text-[10px] text-slate-500">System Control</div>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                  isActive
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/20'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {sidebarOpen && <span className="flex-1 truncate font-medium">{label}</span>}
                {sidebarOpen && isActive && <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </nav>

        {/* Overdue alert */}
        {sidebarOpen && overdueCount > 0 && (
          <div className="mx-2 mb-2 rounded-xl border border-orange-400/20 bg-orange-400/10 px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs text-orange-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{overdueCount} overdue book{overdueCount !== 1 ? 's' : ''}</span>
            </div>
          </div>
        )}

        {/* User + logout */}
        <div className="border-t border-white/10 p-3">
          {sidebarOpen && user && (
            <div className="mb-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
              <div className="truncate text-xs font-medium text-white">{user.displayName || 'Admin'}</div>
              <div className="truncate text-[10px] text-slate-500">{user.email}</div>
              <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-300">
                <Shield className="h-2.5 w-2.5" /> Administrator
              </div>
            </div>
          )}
          <button
            onClick={() => setLogoutModal(true)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 transition hover:bg-red-400/10 hover:text-red-300"
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" />
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0">
        {/* Header */}
        <header className="relative z-10 flex h-16 shrink-0 items-center gap-4 border-b border-white/10 bg-[#08101f]/95 px-5 backdrop-blur-md">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex-1">
            <h1 className="text-base font-semibold text-white">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Admin Panel'}
            </h1>
          </div>

          {/* Bell Notification - First */}
          <div className="relative">
            <button
              onClick={() => setShowNotifications((v) => !v)}
              className="relative rounded-xl p-2 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {showNotifications && (
              <div className="absolute right-0 top-12 z-50 w-80 rounded-2xl border border-white/10 bg-[#0a1124] shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                  <span className="text-sm font-semibold text-white">Notifications</span>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button onClick={handleMarkAllRead} className="text-xs text-sky-400 hover:text-sky-300">
                        Mark all read
                      </button>
                    )}
                    <button onClick={() => setShowNotifications(false)}>
                      <X className="h-4 w-4 text-slate-400 hover:text-white" />
                    </button>
                  </div>
                </div>
                <div className="max-h-80 divide-y divide-white/5 overflow-y-auto">
                  {notifications.length === 0 && (
                    <div className="px-4 py-6 text-center text-sm text-slate-500">No notifications yet.</div>
                  )}
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => { if (!n.isRead) handleMarkRead(n.id); }}
                      className={`w-full px-4 py-3 text-left transition hover:bg-white/[0.04] ${!n.isRead ? 'bg-sky-400/5' : ''}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 shrink-0">{NotifIcon(n.type)}</div>
                        <div className="min-w-0 flex-1">
                          <div className={`text-xs font-medium ${!n.isRead ? 'text-white' : 'text-slate-300'}`}>{n.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">{n.message}</div>
                          <div className="mt-1 text-[10px] text-slate-600">
                            {new Date(n.createdAt).toLocaleString()}
                          </div>
                        </div>
                        {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-400" />}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live indicators - After Bell (clickable like Librarian) */}
          <div className="hidden sm:flex items-center gap-3">
            <button
              onClick={() => setActiveTab('overview')}
              className="flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300 transition hover:border-emerald-400/40 hover:bg-emerald-400/20 cursor-pointer"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live
            </button>
            <button
              onClick={() => setActiveTab('books')}
              className="flex items-center gap-1.5 rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-1 text-xs text-sky-300 transition hover:border-sky-400/40 hover:bg-sky-400/20 cursor-pointer"
            >
              <BookMarked className="h-3.5 w-3.5" />
              {books.length} books
            </button>
          </div>
        </header>

        {/* Tab Content */}
        <main className="relative z-10 flex-1 overflow-auto p-5 lg:p-6">
          {activeTab === 'overview' && (
            <AdminOverview
              books={books}
              transactions={transactions}
              users={users}
              reservationsCount={reservationsCount}
              finesTotal={finesTotal}
            />
          )}
          {activeTab === 'audit' && (
            <AdminAuditTrail
              transactions={transactions}
              auditLogs={auditLogs}
              users={users}
            />
          )}
          {activeTab === 'books' && (
            <AdminBooks
              books={books}
              transactions={transactions}
            />
          )}
          {activeTab === 'users' && (
            <AdminUsers
              users={users}
              transactions={transactions}
              violations={violations}
              fines={fines}
              adminUser={user}
            />
          )}
          {activeTab === 'inventory' && (
            <AdminInventory
              books={books}
              transactions={transactions}
              reservations={reservations}
            />
          )}
          {activeTab === 'librarians' && (
            <AdminLibrarians
              librarians={librarians}
              books={books}
              transactions={transactions}
              adminUser={user}
            />
          )}
        </main>
      </div>

      {/* Logout Modal */}
      {logoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[24px] border border-white/10 bg-[#0a1124] p-6 shadow-2xl">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-red-400/20 bg-red-400/10">
              <LogOut className="h-6 w-6 text-red-400" />
            </div>
            <h3 className="mb-2 text-lg font-semibold text-white">Sign Out</h3>
            <p className="mb-6 text-sm text-slate-400">Are you sure you want to sign out of the admin panel?</p>
            <div className="flex gap-3">
              <button onClick={() => setLogoutModal(false)} className="flex-1 rounded-2xl border border-white/10 py-2.5 text-sm text-slate-300 transition hover:bg-white/[0.04]">
                Cancel
              </button>
              <button onClick={handleLogout} className="flex-1 rounded-2xl bg-gradient-to-r from-red-500 to-rose-500 py-2.5 text-sm font-medium text-white transition hover:from-red-400 hover:to-rose-400">
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
