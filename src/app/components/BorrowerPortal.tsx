import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router';
import {
  AlertCircle,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle,
  Clock,
  Filter,
  LogOut,
  Menu,
  Search,
  Shield,
  User,
  Wallet,
  X,
  CreditCard,
  TriangleAlert,
  Bookmark,
  RefreshCw,
  BookmarkCheck,
  Star,
  Heart,
  Printer,
  Info,
  Download,
  FileText,
  Copy,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../utils/authContext';
import { Book, Transaction, mockBooks } from '../utils/mockData';
import {
  payFine as payBorrowerFine,
  reportLostOrDamagedBook,
  returnBorrowedBook,
  subscribeBorrowerData,
  subscribeBorrowerFines,
  markBorrowerNotificationsRead,
  BorrowerProfile,
  BorrowerBookRecord,
  BorrowerTransactionRecord,
  FineRecord,
  computeIsOverdue,
  reserveBook,
  cancelReservation,
  subscribeUserReservations,
  renewLoan,
  fulfillReservation,
  ReservationRecord,
  subscribeLibrarySettings,
  DEFAULT_LIBRARY_SETTINGS,
  LibrarySettings,
  submitRating,
  subscribeAllRatings,
  RatingRecord,
  addToWishlist,
  removeFromWishlist,
  subscribeUserWishlist,
  WishlistRecord,
  submitBorrowRequest,
  subscribeBorrowerRequests,
  subscribeLibraryNotifications,
  markNotificationRead,
  markAllLibraryNotificationsRead,
  dismissLibraryNotification,
  submitReturnRequest,
  type BorrowRequest,
  type LibraryNotification,
} from '../utils/borrowerFirestore';
import { useWallet } from '../hooks/useWallet';
import { connectLibraryWallet, getNetworkHint } from '../blockchain/contract';

type TabId = 'available' | 'mybooks' | 'history' | 'report' | 'fines' | 'wishlist';
type ReportForm = {
  bookTitle: string;
  bookId: string;
  issueType: 'lost' | 'damaged';
  details: string;
  estimatedFee: number;
};

export default function BorrowerPortal() {
  const { user, logout, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const wallet = useWallet();
  const [activeTab, setActiveTab] = useState<TabId>('available');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'available' | 'unavailable'>('available');
  const [books, setBooks] = useState<Book[]>(mockBooks);
  const [transactions, setTransactions] = useState<BorrowerTransactionRecord[]>([]);
  const [borrowerProfile, setBorrowerProfile] = useState<BorrowerProfile | null>(null);
  const [dismissedNotifications, setDismissedNotifications] = useState<string[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastSyncedBookId, setLastSyncedBookId] = useState<string | null>(null);
  const [pendingBorrowBook, setPendingBorrowBook] = useState<Book | null>(null);
  const [pendingReturnTransaction, setPendingReturnTransaction] = useState<BorrowerTransactionRecord | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [txStatus, setTxStatus] = useState<{ state: 'idle' | 'pending' | 'confirmed' | 'failed'; hash?: string; message?: string }>({
    state: 'idle',
  });
  const [showReportForm, setShowReportForm] = useState(false);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [reportForm, setReportForm] = useState<ReportForm>({
    bookTitle: '',
    bookId: '',
    issueType: 'lost',
    details: '',
    estimatedFee: 0,
  });
  const [fines, setFines] = useState<FineRecord[]>([]);
  const [paymentTarget, setPaymentTarget] = useState<FineRecord | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [returningIds, setReturningIds] = useState<Set<string>>(new Set<string>());
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [copiedBookId, setCopiedBookId] = useState<string | null>(null);
  const [pendingReserveBook, setPendingReserveBook] = useState<Book | null>(null);
  const [renewingIds, setRenewingIds] = useState<Set<string>>(new Set<string>());
  const [librarySettings, setLibrarySettings] = useState<LibrarySettings>({ ...DEFAULT_LIBRARY_SETTINGS });
  const [allRatings, setAllRatings] = useState<RatingRecord[]>([]);
  const [wishlist, setWishlist] = useState<WishlistRecord[]>([]);
  const [ratingTarget, setRatingTarget] = useState<BorrowerTransactionRecord | null>(null);
  const [ratingValue, setRatingValue] = useState(0);
  const [ratingReview, setRatingReview] = useState('');
  const [loanReceipt, setLoanReceipt] = useState<BorrowerTransactionRecord | null>(null);
  const [borrowRequests, setBorrowRequests] = useState<BorrowRequest[]>([]);
  const [libraryNotifications, setLibraryNotifications] = useState<LibraryNotification[]>([]);
  const [submittingBookIds, setSubmittingBookIds] = useState<Set<string>>(new Set<string>());
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [receiptNotif, setReceiptNotif] = useState<LibraryNotification | null>(null);

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'borrower')) {
      navigate('/');
    }
  }, [user, navigate, authLoading]);

  useEffect(() => {
    if (!user || user.role !== 'borrower') return;

    const checkVerificationStatus = async () => {
      const { doc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../utils/firebase');
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.data();

      if (!userData?.verified) {
        navigate('/');
      }
    };

    checkVerificationStatus();

    const setupRealtimeListener = async () => {
      const { doc, onSnapshot } = await import('firebase/firestore');
      const { db } = await import('../utils/firebase');
      const userRef = doc(db, 'users', user.uid);

      const unsubscribe = onSnapshot(
        userRef,
        (docSnap) => {
          const userData = docSnap.data();
          if (userData && !userData.verified) {
            navigate('/');
          }
        },
        (_err) => {}
      );

      return unsubscribe;
    };

    let unsubscribe: (() => void) | undefined;
    setupRealtimeListener().then((unsub) => {
      unsubscribe = unsub;
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid, user?.verified, navigate]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeUserReservations(user.uid, setReservations);
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    const unsub = subscribeLibrarySettings((s) => setLibrarySettings(s));
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeAllRatings((r) => setAllRatings(r));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeUserWishlist(user.uid, (w) => setWishlist(w));
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeBorrowerRequests(user.uid, setBorrowRequests);
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeLibraryNotifications(user.uid, setLibraryNotifications);
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;

    const unsubscribeFines = subscribeBorrowerFines(
      user.uid,
      (loadedFines) => setFines(loadedFines),
      () => {}
    );

    return () => unsubscribeFines();
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;

    setLoading(true);
    setBooks(mockBooks);
    setTransactions([]);
    setBorrowerProfile(null);
    setLastSyncedBookId(null);

    let unsubscribe: (() => void) | undefined;

    subscribeBorrowerData(
      user.uid,
      (data: { profile: BorrowerProfile | null; books: BorrowerBookRecord[]; transactions: Transaction[] }) => {
        const { profile, books: nextBooks, transactions: nextTransactions } = data;
        setBorrowerProfile(profile);
        setReadNotificationIds(profile?.notificationReadIds ?? []);
        setBooks(nextBooks.length > 0 ? nextBooks : mockBooks);
        setTransactions(nextTransactions);
        setLastSyncedBookId(nextBooks[0]?.id || null);
        setLoading(false);
      },
      () => {
        setBooks(mockBooks);
        setLoading(false);
      }
    )
      .then((unsubscribeFn) => {
        unsubscribe = unsubscribeFn;
      })
      .catch(() => {
        setBooks(mockBooks);
        setLoading(false);
      });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  // Scroll behavior: hide header on scroll down, show on scroll up
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollThreshold = 50;
      
      if (currentScrollY < scrollThreshold) {
        setIsHeaderVisible(true);
      } else if (currentScrollY > lastScrollY) {
        // Scrolling down - hide header
        setIsHeaderVisible(false);
      } else if (currentScrollY < lastScrollY) {
        // Scrolling up - show header
        setIsHeaderVisible(true);
      }
      
      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lastScrollY]);

  useEffect(() => {
    if (txStatus.state === 'confirmed') {
      toast.success(txStatus.message ?? 'Transaction confirmed.');
      setTxStatus({ state: 'idle' });
    } else if (txStatus.state === 'failed') {
      toast.error(txStatus.message ?? 'Transaction failed.');
      setTxStatus({ state: 'idle' });
    }
  }, [txStatus.state]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (receiptNotif) { setReceiptNotif(null); return; }
      if (detailBook) { setDetailBook(null); return; }
      if (showLogoutConfirm) { setShowLogoutConfirm(false); return; }
      if (pendingBorrowBook) { setPendingBorrowBook(null); return; }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [receiptNotif, detailBook, showLogoutConfirm, pendingBorrowBook]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const handleMarkAllNotificationsRead = async () => {
    const unreadIds = notifications.map((n) => n.id).filter((id) => !readNotificationIds.includes(id));
    if (unreadIds.length) {
      setReadNotificationIds((prev) => [...prev, ...unreadIds]);
      setDismissedNotifications((prev) => [...prev, ...unreadIds]);
      if (user?.uid) {
        try {
          await markBorrowerNotificationsRead(user.uid, unreadIds);
        } catch (err) {
          console.error('markBorrowerNotificationsRead error:', err);
          setReadNotificationIds((prev) => prev.filter((id) => !unreadIds.includes(id)));
          setDismissedNotifications((prev) => prev.filter((id) => !unreadIds.includes(id)));
          toast.error('Failed to mark notifications as read. Please try again.');
        }
      }
    }
    if (user?.uid) {
      try {
        await markAllLibraryNotificationsRead(user.uid);
      } catch (err) {
        console.error('markAllLibraryNotificationsRead error:', err);
      }
    }
  };

  const handleDismissNotification = async (notificationId: string) => {
    setReadNotificationIds((prev) => (prev.includes(notificationId) ? prev : [...prev, notificationId]));
    setDismissedNotifications((prev) => (prev.includes(notificationId) ? prev : [...prev, notificationId]));
    if (user?.uid) {
      try {
        await markBorrowerNotificationsRead(user.uid, [notificationId]);
      } catch (err) {
        console.error('markBorrowerNotificationsRead error:', err);
        setReadNotificationIds((prev) => prev.filter((id) => id !== notificationId));
        setDismissedNotifications((prev) => prev.filter((id) => id !== notificationId));
        toast.error('Failed to dismiss notification. Please try again.');
      }
    }
  };

  const handleDownloadReceiptPDF = (n: LibraryNotification) => {
    const approvedAtFormatted = n.approvedAt ? new Date(n.approvedAt).toLocaleString() : n.createdAt;
    const qrData = encodeURIComponent(JSON.stringify({ receiptId: n.receiptId ?? n.id, transactionId: n.transactionId ?? '', book: n.bookTitle ?? '', borrower: n.borrowerName ?? '' }));
    const receiptHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Borrow Receipt – ${n.bookTitle ?? 'Book'}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:'Segoe UI',Arial,sans-serif;background:#fff;color:#0f172a;padding:32px;max-width:600px;margin:0 auto;print-color-adjust:exact;-webkit-print-color-adjust:exact}.logo-row{display:flex;align-items:center;gap:12px;margin-bottom:28px}.logo-box{width:48px;height:48px;background:linear-gradient(135deg,#059669,#0d9488);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;color:#fff;flex-shrink:0}.lib-name{font-size:22px;font-weight:800;color:#059669;letter-spacing:-0.5px}.lib-sub{font-size:12px;color:#64748b;margin-top:2px}.receipt-header{text-align:center;padding:18px 0;border-top:2px solid #e2e8f0;border-bottom:2px solid #e2e8f0;margin-bottom:28px}.receipt-title{font-size:24px;font-weight:800;color:#0f172a;letter-spacing:-0.5px}.receipt-id{font-size:13px;color:#64748b;margin-top:6px;font-family:monospace}.status-badge{display:inline-block;background:#d1fae5;color:#065f46;padding:6px 18px;border-radius:999px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-top:12px}.section{margin-bottom:24px}.section-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:#94a3b8;margin-bottom:10px}.row{display:flex;justify-content:space-between;align-items:flex-start;padding:8px 0;border-bottom:1px solid #f1f5f9}.row:last-child{border-bottom:none}.lbl{font-size:13px;color:#64748b}.val{font-size:13px;color:#0f172a;font-weight:600;text-align:right;max-width:58%}.dates-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:24px}.date-card{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px}.date-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:#94a3b8;margin-bottom:5px}.date-val{font-size:17px;font-weight:800;color:#0f172a}.due-val{color:#e11d48}.qr-row{display:flex;align-items:center;justify-content:center;gap:20px;padding:20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:24px}.qr-caption{font-size:12px;color:#64748b;text-align:center;max-width:150px;line-height:1.5}.footer{text-align:center;font-size:12px;color:#94a3b8;border-top:1px dashed #cbd5e1;padding-top:16px;line-height:1.7}@media print{body{padding:0}@page{margin:18mm}}</style></head><body><div class="logo-row"><div class="logo-box">B</div><div><div class="lib-name">BlockLib</div><div class="lib-sub">Blockchain Library Management System</div></div></div><div class="receipt-header"><div class="receipt-title">Official Borrow Receipt</div><div class="receipt-id">Receipt ID: ${n.receiptId ?? n.id}</div>${n.transactionId ? `<div class="receipt-id">Transaction ID: ${n.transactionId}</div>` : ''}<div class="status-badge">&#10003; Approved</div></div><div class="section"><div class="section-label">Borrower Information</div><div class="row"><span class="lbl">Full Name</span><span class="val">${n.borrowerName ?? '&mdash;'}</span></div></div><div class="section"><div class="section-label">Book Details</div><div class="row"><span class="lbl">Title</span><span class="val">${n.bookTitle ?? '&mdash;'}</span></div><div class="row"><span class="lbl">Author</span><span class="val">${n.bookAuthor ?? '&mdash;'}</span></div></div><div class="dates-grid"><div class="date-card"><div class="date-label">Borrow Date</div><div class="date-val">${n.borrowDate ?? '&mdash;'}</div></div><div class="date-card" style="border-color:#fecdd3"><div class="date-label">Due Date</div><div class="date-val due-val">${n.dueDate ?? '&mdash;'}</div></div></div><div class="section"><div class="section-label">Approval Details</div><div class="row"><span class="lbl">Approved By</span><span class="val">${n.approvedBy ?? 'Librarian'}</span></div><div class="row"><span class="lbl">Date &amp; Time Approved</span><span class="val">${approvedAtFormatted}</span></div><div class="row"><span class="lbl">Borrow Status</span><span class="val" style="color:#059669">Approved &#10003;</span></div></div><div class="qr-row"><img src="https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${qrData}" width="110" height="110" alt="QR" style="border-radius:10px"/><div class="qr-caption">Scan to verify the authenticity of this borrow receipt</div></div><div class="footer"><p>BlockLib &mdash; Blockchain Library Management System</p><p>This receipt is digitally generated and blockchain-verified.</p><p style="margin-top:4px;font-size:11px">Generated on ${new Date().toLocaleString()}</p></div></body></html>`;
    const printWindow = window.open('', '_blank', 'width=700,height=900');
    if (printWindow) {
      printWindow.document.write(receiptHtml);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => { printWindow.print(); }, 600);
    }
  };

  const confirmBorrowBook = async () => {
    if (!pendingBorrowBook) return;
    const book = pendingBorrowBook;
    setPendingBorrowBook(null);
    await handleBorrowBook(book);
  };

  const confirmReturnBook = async () => {
    if (!pendingReturnTransaction) return;
    const transaction = pendingReturnTransaction;
    setPendingReturnTransaction(null);
    await handleReturnBook(transaction);
  };

  const borrowerTransactions = useMemo(() => {
    const membershipId = borrowerProfile?.membershipId || user?.membershipId || user?.uid;
    return transactions.filter((transaction) => transaction.borrowerId === membershipId || transaction.borrowerId === user?.uid);
  }, [transactions, borrowerProfile?.membershipId, user?.membershipId, user?.uid]);

  const availableBooks = books;

  const currentlyBorrowed = borrowerTransactions.filter(
    (transaction) =>
      (transaction.status === 'borrowed' || transaction.status === 'overdue' || transaction.status === 'return_pending') &&
      transaction.transactionType !== 'return'
  );
  const returnedBooks = borrowerTransactions.filter((transaction) => transaction.status === 'returned');
  const overdueBooks = currentlyBorrowed.filter((t) => computeIsOverdue(t.dueDate, t.status, now, t.returnDate));
  const isAtBorrowLimit = currentlyBorrowed.length >= librarySettings.maxBooksPerBorrower;

  const bookRatingMap = useMemo(() => {
    const map: Record<string, { avg: number; count: number }> = {};
    allRatings.forEach((r) => {
      if (!map[r.bookId]) map[r.bookId] = { avg: 0, count: 0 };
      map[r.bookId].count++;
      map[r.bookId].avg += r.rating;
    });
    Object.keys(map).forEach((k) => { map[k].avg = map[k].avg / map[k].count; });
    return map;
  }, [allRatings]);

  const wishlistMap = useMemo(() => {
    const map: Record<string, string> = {};
    wishlist.forEach((w) => { map[w.bookId] = w.id; });
    return map;
  }, [wishlist]);

  const handleToggleWishlist = async (book: Book) => {
    if (!user) return;
    const wishlistId = wishlistMap[book.id];
    try {
      if (wishlistId) {
        await removeFromWishlist(wishlistId);
        toast.success('Removed from wishlist.');
      } else {
        await addToWishlist({ userId: user.uid, bookId: book.id, bookTitle: book.title, author: book.author, genre: book.genre, coverImage: book.coverImage, isbn: book.isbn });
        toast.success('Added to wishlist.');
      }
    } catch { toast.error('Failed to update wishlist.'); }
  };

  const handleSubmitRating = async () => {
    if (!user || !ratingTarget || ratingValue === 0) return;
    try {
      await submitRating({ bookId: ratingTarget.bookId, userId: user.uid, borrowerName: user.displayName ?? user.email ?? 'Borrower', rating: ratingValue, review: ratingReview });
      toast.success('Rating submitted. Thank you!');
      setRatingTarget(null); setRatingValue(0); setRatingReview('');
    } catch { toast.error('Failed to submit rating.'); }
  };

  const genres = Array.from(new Set(books.map((book) => book.genre)));

  const yearBounds = useMemo(() => {
    const years = books.map((b) => b.publishedYear).filter(Boolean);
    return {
      min: years.length ? Math.min(...years) : 1900,
      max: years.length ? Math.max(...years) : new Date().getFullYear(),
    };
  }, [books]);

  const hasActiveFilters =
    searchQuery !== '' ||
    selectedGenre !== 'all' ||
    yearFrom !== '' ||
    yearTo !== '' ||
    false;

  const filteredBooks = availableBooks.filter((book) => {
    const matchesSearch =
      book.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      book.author.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGenre = selectedGenre === 'all' || book.genre === selectedGenre;
    const matchesYearFrom = yearFrom === '' || book.publishedYear >= Number(yearFrom);
    const matchesYearTo = yearTo === '' || book.publishedYear <= Number(yearTo);
    const matchesAvailability =
      availabilityFilter === 'available' ? book.availableCopies > 0 : book.availableCopies === 0;
    return matchesSearch && matchesGenre && matchesYearFrom && matchesYearTo && matchesAvailability;
  });

  const notifications = useMemo(() => {
    const dueSoon = currentlyBorrowed.filter((transaction) => {
      const dueDateObj = /^\d{4}-\d{2}-\d{2}$/.test(transaction.dueDate)
        ? new Date(`${transaction.dueDate}T00:00:00`)
        : new Date(transaction.dueDate);
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const daysUntilDue = Math.ceil((dueDateObj.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
      return daysUntilDue > 0 && daysUntilDue <= 3;
    });

    const overdue = borrowerTransactions.filter((transaction) =>
      (transaction.status === 'borrowed' || transaction.status === 'overdue') &&
      transaction.transactionType !== 'return' &&
      computeIsOverdue(transaction.dueDate, transaction.status, now, transaction.returnDate)
    );

    const returned = returnedBooks.slice(0, 3).map((transaction) => ({
      id: `returned-${transaction.id}`,
      type: 'returned',
      message: `You returned "${transaction.bookTitle}"`,
      time: `${transaction.returnDate || transaction.borrowDate}`,
      icon: CheckCircle,
      color: 'text-cyan-400',
      bgColor: 'bg-emerald-50',
    }));

    const reservationReady = reservations
      .filter((r) => r.status === 'notified')
      .map((r) => ({
        id: `reservation-ready-${r.id}`,
        type: 'reservation_ready',
        message: `"${r.bookTitle}" is now available! Head to the library to borrow it.`,
        time: r.notifiedAt ?? r.createdAt,
        icon: BookmarkCheck,
        color: 'text-teal-600',
        bgColor: 'bg-teal-50',
      }));

    return [
      ...reservationReady,
      ...dueSoon.map((transaction) => ({
        id: `due-${transaction.id}`,
        type: 'due_soon',
        message: `${transaction.bookTitle} is due on ${transaction.dueDate}`,
        time: transaction.borrowDate,
        icon: Clock,
        color: 'text-yellow-600',
        bgColor: 'bg-yellow-50',
      })),
      ...overdue.map((transaction) => ({
        id: `overdue-${transaction.id}`,
        type: 'overdue',
        message: `${transaction.bookTitle} is overdue`,
        time: transaction.dueDate,
        icon: AlertCircle,
        color: 'text-red-600',
        bgColor: 'bg-red-50',
      })),
      ...returned,
    ]
      .filter((notification) => !dismissedNotifications.includes(notification.id))
      .filter((notification) => !readNotificationIds.includes(notification.id))
      .slice(0, 8);
  }, [borrowerTransactions, currentlyBorrowed, returnedBooks, dismissedNotifications, readNotificationIds, now, reservations]);

  const unreadLibraryNotifCount = libraryNotifications.filter((n) => !n.isRead && !n.dismissed).length;
  const unreadNotificationCount = notifications.length + unreadLibraryNotifCount;

  const handleBorrowBook = async (book: Book) => {
    if (!user) return;
    setSubmittingBookIds((prev) => new Set([...prev, book.id]));
    try {
      await submitBorrowRequest({
        borrowerId: user.uid,
        borrowerName: borrowerProfile?.displayName ?? user.displayName ?? user.email ?? 'Borrower',
        borrowerEmail: user.email ?? undefined,
        membershipId: borrowerProfile?.membershipId || user.membershipId || user.uid,
        book: book as any,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit borrow request');
      console.error('Failed to submit borrow request:', error);
    } finally {
      setSubmittingBookIds((prev) => { const next = new Set(prev); next.delete(book.id); return next; });
    }
  };

  const handleReturnBook = async (transaction: BorrowerTransactionRecord) => {
    if (!user) return;

    setReturningIds((prev) => new Set([...prev, transaction.id]));

    try {
      setTxStatus({ state: 'pending', message: 'Submitting return request...' });
      const returned = await submitReturnRequest({ transaction });

      setReturningIds((prev) => { const next = new Set(prev); next.delete(transaction.id); return next; });
      setTxStatus({
        state: 'confirmed',
        message: 'Your return request has been submitted. Please wait for the librarian to confirm the physical return of the book.',
      });
    } catch (error) {
      setReturningIds((prev) => { const next = new Set(prev); next.delete(transaction.id); return next; });
      setTxStatus({
        state: 'failed',
        message: error instanceof Error ? error.message : 'Failed to submit return request. Please try again.',
      });
      console.error('Failed to submit return request:', error);
    }
  };

  const handleCopyBookId = async (bookId: string) => {
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(bookId);
      } else {
        // Fallback for non-secure contexts (HTTP localhost)
        const textArea = document.createElement('textarea');
        textArea.value = bookId;
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        textArea.style.top = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        if (!successful) throw new Error('execCommand failed');
      }
      setCopiedBookId(bookId);
      toast.success('Book ID copied to clipboard');
      setTimeout(() => setCopiedBookId(null), 2000);
    } catch {
      toast.error('Failed to copy Book ID');
    }
  };

  const createFine = async (payload: ReportForm) => {
    if (!user) return;

    try {
      const reported = await reportLostOrDamagedBook({
        borrowerId: user.uid,
        borrowerName: userName,
        bookId: payload.bookId,
        bookTitle: payload.bookTitle,
        issueType: payload.issueType,
        details: payload.details,
        estimatedFee: payload.estimatedFee || undefined,
      });

      const amount = reported.penaltyAmount ?? (payload.estimatedFee || (payload.issueType === 'lost' ? 500 : 250));
      toast.success(`Report submitted. Fine of ${amount.toLocaleString()} has been recorded.`);
      setShowReportForm(false);
      setReportForm({
        bookTitle: '',
        bookId: '',
        issueType: 'lost',
        details: '',
        estimatedFee: 0,
      });
      setActiveTab('fines');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit report');
    }
  };

  const payFine = async (fineId: string) => {
    try {
      await payBorrowerFine(fineId);
      toast.success('Payment processed successfully.');
      setPaymentTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to process payment');
    }
  };

  const handleReserveBook = async (book: Book) => {
    if (!user) return;
    setPendingReserveBook(null);
    try {
      await reserveBook({
        borrowerId: user.uid,
        borrowerName: borrowerProfile?.displayName ?? user.displayName ?? user.email ?? 'Borrower',
        bookId: book.id,
        bookTitle: book.title,
        coverImage: book.coverImage,
      });
      toast.success(`"${book.title}" has been reserved. You'll be notified when it's available.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to reserve book.');
    }
  };

  const handleCancelReservation = async (reservation: ReservationRecord) => {
    if (!user) return;
    try {
      await cancelReservation(reservation.id, user.uid);
      toast.success(`Reservation for "${reservation.bookTitle}" cancelled.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to cancel reservation.');
    }
  };

  const handleFulfillReservation = async (reservation: ReservationRecord) => {
    if (!user) return;
    try {
      await fulfillReservation(reservation.id);
      toast.success(`Reservation for "${reservation.bookTitle}" marked as fulfilled.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update reservation.');
    }
  };

  const handleRenewLoan = async (transaction: BorrowerTransactionRecord) => {
    if (!user) return;
    setRenewingIds((prev) => new Set([...prev, transaction.id]));
    try {
      const { newDueDate } = await renewLoan({ transactionId: transaction.id, borrowerId: user.uid });
      toast.success(`Loan renewed! New due date: ${newDueDate}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to renew loan.');
    } finally {
      setRenewingIds((prev) => { const next = new Set(prev); next.delete(transaction.id); return next; });
    }
  };

  const userName = borrowerProfile?.displayName?.trim() || user?.displayName?.trim() || user?.email?.split('@')[0] || 'Borrower';

  const navItems: { id: TabId; label: string; icon: typeof BookOpen; badge?: number }[] = [
    { id: 'available', label: 'Available Books', icon: BookOpen },
    { id: 'mybooks', label: 'My Books', icon: BookMarked },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'report', label: 'Lost/Damaged', icon: TriangleAlert },
    { id: 'fines', label: 'Fines & Payments', icon: CreditCard, badge: fines.filter((fine) => fine.status === 'unpaid').length || undefined },
    { id: 'wishlist', label: 'Wishlist', icon: Heart, badge: wishlist.length || undefined },
  ];

  return (
    <div className="relative min-h-screen bg-[#0F172A] overflow-x-hidden">
      <div className="relative z-10">
      <header className={`fixed left-0 right-0 top-0 z-50 border-b border-white/5 bg-[#0F172A]/95 shadow-lg shadow-black/20 backdrop-blur-2xl transition-transform duration-300 ease-in-out ${isHeaderVisible ? 'translate-y-0' : '-translate-y-full'}`}>
        <div className="mx-auto max-w-screen-2xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-3">
            <div className="flex shrink-0 items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-transparent p-1">
                <img src="/B-LMS Logo.png" alt="BlockLib" className="h-full w-full object-contain drop-shadow-lg rounded-xl" style={{imageRendering: 'auto', WebkitFontSmoothing: 'antialiased'}} />
              </div>
              <div className="hidden sm:block">
                <h1 className="bg-gradient-to-r from-cyan-400 to-emerald-400 bg-clip-text text-base font-bold text-transparent leading-tight">BlockLib</h1>
                <p className="text-[10px] text-slate-500 leading-tight">Borrower Portal · {userName}</p>
              </div>
            </div>

            <div className="hidden items-center gap-2 md:flex">
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs shadow-sm">
                <div className={`h-2 w-2 shrink-0 rounded-full ${wallet.connected ? 'bg-cyan-400' : 'bg-slate-500'}`} />
                <Wallet className="h-3.5 w-3.5 text-slate-500" />
                {wallet.available ? (
                  wallet.connected ? (
                    <>
                      <span className="font-mono text-cyan-300">{wallet.shortAddress}</span>
                      <span className="text-slate-600">·</span>
                      <span className={`text-[10px] ${wallet.correctNetwork ? 'text-cyan-400' : 'text-amber-400'}`}>{wallet.correctNetwork ? getNetworkHint() : 'Wrong net'}</span>
                    </>
                  ) : (
                    <button onClick={wallet.connect} className="font-medium text-cyan-300 transition-colors hover:text-cyan-300">Connect</button>
                  )
                ) : (
                  <span className="text-slate-500">No MetaMask</span>
                )}
              </div>
              <button
                onClick={async () => { try { const address = await connectLibraryWallet(); if (address) await wallet.connect(); } catch { await wallet.connect(); } }}
                className="rounded-xl border border-white/10 p-2.5 text-slate-400 transition-all hover:bg-white/10 hover:text-cyan-300 active:scale-95"
                title="Sync Wallet"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <button
                onClick={() => setShowNotificationPanel((prev) => !prev)}
                className="relative rounded-xl p-2.5 text-slate-400 transition-all hover:bg-white/10 hover:text-white"
              >
                <Bell className="h-5 w-5" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-white">
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </span>
                )}
              </button>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-3 shadow-sm">
                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 text-xs font-bold text-white">
                  {userName.charAt(0).toUpperCase()}
                </div>
                <div className="flex flex-col">
                  <span className="max-w-[120px] truncate text-sm font-medium text-slate-200 leading-tight">{userName}</span>
                  {borrowerProfile?.membershipId && !wallet.connected && (
                    <span className="text-[9px] text-amber-400/80 leading-tight">Wallet not connected</span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setShowLogoutConfirm(true)}
                className="rounded-xl border border-white/10 p-2.5 text-slate-400 transition-all hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>

            <button
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 shadow-sm transition-all hover:bg-white/10 md:hidden"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
          {mobileMenuOpen && (
            <div className="space-y-2 border-t border-white/5 pb-4 pt-3 md:hidden">
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs">
                <Wallet className="h-3.5 w-3.5 text-cyan-400" />
                {wallet.available ? (
                  wallet.connected ? (
                    <span className="font-mono text-cyan-300">{wallet.shortAddress}</span>
                  ) : (
                    <button onClick={wallet.connect} className="font-medium text-cyan-300">Connect Wallet</button>
                  )
                ) : (
                  <span className="text-slate-500">MetaMask unavailable</span>
                )}
              </div>
              <p className="px-1 text-[10px] text-slate-500">{wallet.correctNetwork ? getNetworkHint() : 'Switch to Polygon Amoy or Base Sepolia'}</p>
              <button
                onClick={async () => { try { const address = await connectLibraryWallet(); if (address) await wallet.connect(); } catch { await wallet.connect(); } }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20"
              >
                <RefreshCw className="h-4 w-4" /> Sync Wallet
              </button>
              <button
                onClick={() => { setShowNotificationPanel((prev) => !prev); setMobileMenuOpen(false); }}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-300"
              >
                <span className="flex items-center gap-2"><Bell className="h-4 w-4" /> Notifications</span>
                {unreadNotificationCount > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white">{unreadNotificationCount}</span>}
              </button>
              <button
                onClick={() => setShowLogoutConfirm(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-400"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>
          )}
        </div>
      </header>

      <div className={`fixed left-0 right-0 top-14 z-40 border-b border-white/5 bg-[#0F172A]/95 backdrop-blur-2xl transition-transform duration-300 ease-in-out ${isHeaderVisible ? 'translate-y-0' : '-translate-y-full'}`}>
        <div className="mx-auto max-w-screen-2xl px-4 sm:px-6">
          <nav className="flex w-full gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
            {navItems.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-1 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-medium transition-all duration-200 ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-cyan-600 to-emerald-500 text-white shadow-md shadow-emerald-500/15'
                    : 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
                }`}
              >
                <tab.icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline truncate">{tab.label}</span>
                {tab.badge && tab.badge > 0 && (
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${activeTab === tab.id ? 'bg-white/25 text-white' : 'bg-rose-500 text-white'}`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Notification Dropdown Panel */}
      {showNotificationPanel && (
        <div className="fixed right-4 top-16 z-[60] w-[380px] max-h-[80vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/50 backdrop-blur-xl sm:right-6">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-cyan-900/20 to-emerald-900/10 px-5 py-3 backdrop-blur-xl">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Bell className="h-4 w-4 text-cyan-300" />
              Notifications
              {unreadNotificationCount > 0 && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-300">{unreadNotificationCount}</span>}
            </h2>
            <div className="flex items-center gap-2">
              {unreadNotificationCount > 0 && (
                <button onClick={handleMarkAllNotificationsRead} className="text-xs font-semibold text-cyan-300 transition-colors hover:text-cyan-200">Mark all read</button>
              )}
              <button onClick={() => setShowNotificationPanel(false)} className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-white/10 hover:text-slate-300">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="divide-y divide-white/5">
            {notifications.length === 0 && libraryNotifications.filter((n) => !n.dismissed).length === 0 ? (
              <div className="py-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5">
                  <Bell className="h-6 w-6 text-slate-600" />
                </div>
                <p className="text-sm font-medium text-slate-400">All caught up!</p>
                <p className="mt-1 text-xs text-slate-600">No notifications</p>
              </div>
            ) : (
              <>
                {(() => {
                  const active = libraryNotifications.filter((n) => !n.dismissed);
                  const getGroup = (dateStr: string) => {
                    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    const d = new Date(dateStr);
                    const diff = Math.floor((today.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
                    if (diff === 0) return 'Today';
                    if (diff === 1) return 'Yesterday';
                    if (diff <= 7) return 'This Week';
                    return 'Earlier';
                  };
                  const groups = ['Today', 'Yesterday', 'This Week', 'Earlier'];
                  return groups.map((group) => {
                    const items = active.filter((n) => getGroup(n.createdAt) === group);
                    if (items.length === 0) return null;
                    return (
                      <div key={group}>
                        <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-600 bg-white/[0.02]">{group}</div>
                        {items.map((n) => (
                          <div
                            key={n.id}
                            className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                              n.isRead
                                ? 'opacity-60 hover:bg-white/5'
                                : 'cursor-pointer border-l-2 border-emerald-500/60 bg-emerald-500/5 hover:bg-cyan-500/10'
                            }`}
                            onClick={() => { if (!n.isRead) void markNotificationRead(n.id); }}
                            role={!n.isRead ? 'button' : undefined}
                            tabIndex={!n.isRead ? 0 : undefined}
                            onKeyDown={!n.isRead ? (e) => { if (e.key === 'Enter') void markNotificationRead(n.id); } : undefined}
                          >
                            <div className="relative shrink-0">
                              <div className={`flex h-9 w-9 items-center justify-center rounded-lg shadow-sm ${
                                n.type === 'borrow_approved' ? 'bg-cyan-500/20' : n.type === 'borrow_rejected' ? 'bg-rose-500/20' : 'bg-teal-500/20'
                              }`}>
                                {n.type === 'borrow_approved' ? <CheckCircle className="h-4 w-4 text-cyan-300" /> :
                                 n.type === 'borrow_rejected' ? <X className="h-4 w-4 text-rose-400" /> :
                                 <BookOpen className="h-4 w-4 text-cyan-400" />}
                              </div>
                              {!n.isRead && (
                                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[#1E293B]" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-xs font-semibold ${n.isRead ? 'text-slate-500' : 'text-slate-100'}`}>{n.title}</p>
                              <p className={`mt-0.5 text-xs leading-relaxed ${n.isRead ? 'text-slate-500' : 'text-slate-300'}`}>{n.message}</p>
                              <p className="mt-1 text-[10px] text-slate-600">{n.createdAt}</p>
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); void dismissLibraryNotification(n.id); }}
                              className="shrink-0 rounded p-1 text-slate-600 transition-all hover:bg-rose-500/10 hover:text-rose-400"
                              aria-label="Dismiss"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  });
                })()}
              </>
            )}
          </div>
        </div>
      )}

      <div className="mt-32 border-b border-white/5 bg-[#0F172A]/95 px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-screen-2xl">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {loading
              ? [...Array(4)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/5 shadow-sm" />)
              : (
                <>
              <div onClick={() => setActiveTab('mybooks')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setActiveTab('mybooks')} className={`relative cursor-pointer overflow-hidden rounded-2xl border p-5 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-cyan-500/10 active:scale-[0.98] ${isAtBorrowLimit ? 'border-amber-500/30 bg-gradient-to-br from-amber-900/30 to-orange-900/20' : 'border-white/10 bg-[#1E293B]'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Books Borrowed</p>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className={`text-3xl font-bold ${isAtBorrowLimit ? 'text-amber-400' : 'text-white'}`}>{currentlyBorrowed.length}</span>
                      <span className="text-sm text-slate-500">/ {librarySettings.maxBooksPerBorrower}</span>
                    </div>
                  </div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${isAtBorrowLimit ? 'bg-amber-500/20' : 'bg-cyan-500/20'}`}>
                    <BookMarked className={`h-5 w-5 ${isAtBorrowLimit ? 'text-amber-400' : 'text-cyan-300'}`} />
                  </div>
                </div>
                <div className="mt-4 h-1.5 w-full rounded-full bg-white/10">
                  <div className={`h-1.5 rounded-full transition-all duration-500 ${isAtBorrowLimit ? 'bg-amber-400' : 'bg-gradient-to-r from-emerald-400 to-cyan-500'}`} style={{ width: `${Math.min((currentlyBorrowed.length / librarySettings.maxBooksPerBorrower) * 100, 100)}%` }} />
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <p className="text-[11px] text-slate-500">{isAtBorrowLimit ? '⚠ Limit reached' : `${librarySettings.maxBooksPerBorrower - currentlyBorrowed.length} slots available`}</p>
                  <span className="text-[10px] font-semibold text-cyan-400/60">View →</span>
                </div>
              </div>
              <div onClick={() => setActiveTab('mybooks')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setActiveTab('mybooks')} className="relative cursor-pointer overflow-hidden rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-900/30 to-red-900/20 p-5 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-rose-500/10 active:scale-[0.98]">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">Overdue</p>
                    <p className="mt-2 text-3xl font-bold text-rose-400">{overdueBooks.length}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20">
                    <AlertCircle className="h-5 w-5 text-rose-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-rose-400/80">{overdueBooks.length > 0 ? '⚠ Action required' : '✓ All books on time'}</p>
                  <span className="text-[10px] font-semibold text-rose-400/60">View →</span>
                </div>
              </div>
              <div onClick={() => setActiveTab('history')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setActiveTab('history')} className="relative cursor-pointer overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-emerald-900/30 to-teal-900/20 p-5 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-cyan-500/10 active:scale-[0.98]">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">Returned</p>
                    <p className="mt-2 text-3xl font-bold text-cyan-300">{returnedBooks.length}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20">
                    <CheckCircle className="h-5 w-5 text-cyan-300" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-cyan-300/80">Total returned books</p>
                  <span className="text-[10px] font-semibold text-cyan-300/60">View →</span>
                </div>
              </div>
              <div onClick={() => setActiveTab('fines')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setActiveTab('fines')} className="relative cursor-pointer overflow-hidden rounded-2xl border border-teal-500/20 bg-gradient-to-br from-teal-900/30 to-slate-800/40 p-5 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-teal-500/10 active:scale-[0.98]">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Unpaid Fines</p>
                    <p className="mt-2 text-3xl font-bold text-white">{fines.filter((f) => f.status === 'unpaid').length}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20">
                    <CreditCard className="h-5 w-5 text-cyan-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-slate-500">₱{fines.filter((f) => f.status === 'unpaid').reduce((s, f) => s + f.amount, 0).toLocaleString()} outstanding</p>
                  <span className="text-[10px] font-semibold text-cyan-400/60">View →</span>
                </div>
              </div>
                </>
              )
            }
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-screen-2xl px-4 pb-24 pt-0 sm:pb-5 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-md">
                <div className="h-52 animate-pulse bg-white/5" />
                <div className="space-y-2.5 p-4">
                  <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-white/5" />
                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-white/5" />
                  <div className="mt-1 h-3 w-1/4 animate-pulse rounded-full bg-white/5" />
                  <div className="mt-3 h-9 animate-pulse rounded-xl bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
            >
            {activeTab === 'available' && (
              <div className="space-y-6">
                {isAtBorrowLimit && (
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-900/20 px-4 py-3.5 shadow-sm">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                    <div>
                      <p className="text-sm font-semibold text-amber-300">Borrow limit reached ({currentlyBorrowed.length} / {librarySettings.maxBooksPerBorrower} books)</p>
                      <p className="text-xs text-amber-400/80">Return a book before borrowing another. You can still reserve unavailable books.</p>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-3 md:flex-row">
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        placeholder="Search books by title or author..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 transition-all focus:border-emerald-500/50 focus:bg-white/8 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <div className="relative">
                        <Filter className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <select
                          value={selectedGenre}
                          onChange={(e) => setSelectedGenre(e.target.value)}
                          className="appearance-none rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-8 text-sm text-slate-300 focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        >
                          <option value="all" className="bg-[#1E293B]">All Genres</option>
                          {genres.map((genre) => <option key={genre} value={genre} className="bg-[#1E293B]">{genre}</option>)}
                        </select>
                      </div>
                      <select
                        value={availabilityFilter}
                        onChange={(e) => setAvailabilityFilter(e.target.value as 'available' | 'unavailable')}
                        className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-slate-300 focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      >
                        <option value="available" className="bg-[#1E293B]">Available</option>
                        <option value="unavailable" className="bg-[#1E293B]">Not Available</option>
                      </select>
                      <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                        <span className="text-xs text-slate-500">Year</span>
                        <input type="number" placeholder={String(yearBounds.min)} value={yearFrom} onChange={(e) => setYearFrom(e.target.value)} className="w-16 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-600" min={yearBounds.min} max={yearBounds.max} />
                        <span className="text-xs text-slate-600">–</span>
                        <input type="number" placeholder={String(yearBounds.max)} value={yearTo} onChange={(e) => setYearTo(e.target.value)} className="w-16 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-600" min={yearBounds.min} max={yearBounds.max} />
                      </div>
                      {hasActiveFilters && (
                        <button
                          onClick={() => { setSearchQuery(''); setSelectedGenre('all'); setYearFrom(''); setYearTo(''); setAvailabilityFilter('available'); }}
                          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" /> Clear
                        </button>
                      )}
                    </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">{filteredBooks.length} book{filteredBooks.length !== 1 ? 's' : ''} found</span>
                  {lastSyncedBookId && <span className="text-[11px] text-slate-600">Synced • latest: {lastSyncedBookId}</span>}
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {filteredBooks.map((book) => (
                    <div key={book.id} className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-md transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/30 hover:shadow-xl hover:shadow-cyan-500/10">
                      <div className="relative cursor-pointer overflow-hidden" onClick={() => setDetailBook(book)}>
                        <img
                          key={book.isbn}
                          src={`https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg`}
                          alt={book.title}
                          className="h-52 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          onLoad={(e) => {
                            const img = e.currentTarget;
                            if (img.naturalWidth > 1) return;
                            if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = `https://books.google.com/books/content?vid=ISBN${book.isbn}&printsec=frontcover&img=1&zoom=1`; }
                            else { img.src = book.coverImage; }
                          }}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = `https://books.google.com/books/content?vid=ISBN${book.isbn}&printsec=frontcover&img=1&zoom=1`; }
                            else { img.src = book.coverImage; }
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                        <button
                          onClick={(e) => { e.stopPropagation(); handleToggleWishlist(book); }}
                          className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full shadow-md backdrop-blur-sm transition-all duration-200 ${wishlistMap[book.id] ? 'bg-rose-500 text-white scale-110' : 'bg-white/90 text-slate-400 hover:bg-rose-50 hover:text-rose-500 hover:scale-110'}`}
                        >
                          <Heart className={`h-4 w-4 ${wishlistMap[book.id] ? 'fill-current' : ''}`} />
                        </button>
                        {book.availableCopies > 0 ? (
                          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                            {book.availableCopies} available
                          </span>
                        ) : (
                          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-slate-700/80 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                            Unavailable
                          </span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-4">
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-100">{book.title}</h3>
                            <p className="mt-0.5 truncate text-xs text-slate-400">{book.author}</p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-cyan-500/20 px-2 py-1 text-[10px] font-medium text-cyan-300">{book.publishedYear}</span>
                        </div>
                        <div className="mb-3 flex items-center gap-2">
                          <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">{book.genre}</span>
                          {bookRatingMap[book.id] && (
                            <div className="flex items-center gap-0.5">
                              {[1,2,3,4,5].map((s) => <Star key={s} className={`h-3 w-3 ${s <= Math.round(bookRatingMap[book.id].avg) ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`} />)}
                              <span className="ml-1 text-[10px] text-slate-400">({bookRatingMap[book.id].count})</span>
                            </div>
                          )}
                        </div>
                        <div className="mb-4">
                          <div className="h-1.5 w-full rounded-full bg-white/10">
                            <div className="h-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-500 transition-all" style={{ width: `${(book.availableCopies / book.totalCopies) * 100}%` }} />
                          </div>
                        </div>
                        <div className="mt-auto">
                          {(() => {
                            const myReservation = reservations.find((r) => r.bookId === book.id && (r.status === 'active' || r.status === 'notified'));
                            const hasPendingReq = borrowRequests.some((r) => r.bookId === book.id && r.status === 'pending');
                            const hasApprovedReq = borrowRequests.some((r) => r.bookId === book.id && r.status === 'approved')
                              && currentlyBorrowed.some((t) => t.bookId === book.id);
                            const isSubmitting = submittingBookIds.has(book.id);
                            if (book.availableCopies > 0 || hasPendingReq || hasApprovedReq || isSubmitting) {
                              if (isSubmitting) {
                                return (
                                  <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 py-2.5 text-xs font-semibold text-cyan-300">
                                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
                                    Requesting...
                                  </div>
                                );
                              }
                              if (hasPendingReq) {
                                return (
                                  <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 py-2.5 text-xs font-semibold text-amber-400">
                                    <Clock className="h-3.5 w-3.5" />
                                    Waiting for Approval
                                  </div>
                                );
                              }
                              if (hasApprovedReq) {
                                return <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 py-2.5 text-xs font-semibold text-cyan-300"><CheckCircle className="h-3.5 w-3.5" />Approved – Check My Books</div>;
                              }
                              if (isAtBorrowLimit) {
                                return <div className="w-full cursor-not-allowed rounded-xl border border-amber-500/30 bg-amber-500/10 py-2 text-center text-xs font-medium text-amber-400">Limit reached ({currentlyBorrowed.length}/{librarySettings.maxBooksPerBorrower})</div>;
                              }
                              return <button onClick={() => setPendingBorrowBook(book)} className="w-full rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all duration-200 hover:from-emerald-500 hover:to-teal-500 hover:shadow-lg hover:shadow-cyan-500/30 active:scale-95">Request to Borrow</button>;
                            }
                            if (myReservation) {
                              return (
                                <div className="space-y-2">
                                  <div className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold ${myReservation.status === 'notified' ? 'bg-teal-500/20 text-cyan-300' : 'bg-white/5 text-slate-400'}`}>
                                    <BookmarkCheck className="h-3.5 w-3.5" />
                                    {myReservation.status === 'notified' ? 'Available — pick it up!' : 'Reserved'}
                                  </div>
                                  <button onClick={() => handleCancelReservation(myReservation)} className="w-full rounded-xl border border-white/10 bg-white/5 py-2 text-xs text-slate-400 transition-colors hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400">Cancel Reservation</button>
                                </div>
                              );
                            }
                            return <button onClick={() => setPendingReserveBook(book)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-teal-500/20 transition-all hover:from-teal-500 hover:to-cyan-500 active:scale-95"><Bookmark className="h-3.5 w-3.5" />Reserve</button>;
                          })()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {filteredBooks.length === 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#1E293B] py-16 text-center shadow-sm">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5">
                      <BookOpen className="h-8 w-8 text-slate-500" />
                    </div>
                    <p className="font-medium text-slate-400">No books found</p>
                    <p className="mt-1 text-sm text-slate-500">Try adjusting your search or filters</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'mybooks' && (
              <div className="space-y-6">

                {borrowRequests.filter((r) => r.status === 'pending' || r.status === 'rejected').length > 0 && (
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                    <div className="border-b border-white/5 bg-gradient-to-r from-amber-900/20 to-orange-900/10 px-6 py-4">
                      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                        <Clock className="h-5 w-5 text-amber-400" />
                        Borrow Requests
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-400">{borrowRequests.filter((r) => r.status === 'pending').length} pending</span>
                      </h2>
                    </div>
                    <div className="divide-y divide-white/5">
                      {borrowRequests.filter((r) => r.status === 'pending' || r.status === 'rejected').map((req) => (
                        <div key={req.id} className="flex items-center gap-4 px-5 py-4 hover:bg-white/5 transition-colors">
                          {req.bookCover ? (
                            <img src={req.bookCover} alt={req.bookTitle} className="h-14 w-10 shrink-0 rounded-xl object-cover shadow-sm" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                          ) : (
                            <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                              <BookOpen className="h-4 w-4 text-slate-500" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-100">{req.bookTitle}</p>
                            {req.bookAuthor && <p className="text-xs text-slate-400">{req.bookAuthor}</p>}
                            <p className="mt-0.5 text-xs text-slate-500">Requested on {req.requestedAt}</p>
                            {req.status === 'rejected' && req.rejectionReason && <p className="mt-0.5 text-xs text-rose-400">{req.rejectionReason}</p>}
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            req.status === 'pending' ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400'
                          }`}>
                            {req.status === 'pending' ? 'Pending' : 'Rejected'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                  <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-cyan-900/20 to-emerald-900/10 px-6 py-4">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                      <BookMarked className="h-5 w-5 text-cyan-300" />
                      Currently Borrowed
                      <span className="ml-1 rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-300">{currentlyBorrowed.length}</span>
                    </h2>
                  </div>
                  <div className="divide-y divide-white/5">
                    {currentlyBorrowed.length === 0 ? (
                      <div className="py-14 text-center">
                        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5">
                          <BookOpen className="h-7 w-7 text-slate-500" />
                        </div>
                        <p className="font-medium text-slate-400">No borrowed books</p>
                        <p className="mt-1 text-sm text-slate-500">Visit Available Books to borrow something</p>
                      </div>
                    ) : (
                      currentlyBorrowed.map((transaction) => {
                        const book = books.find((item) => item.id === transaction.bookId);
                        const isOverdue = computeIsOverdue(transaction.dueDate, transaction.status, now, transaction.returnDate);
                        const dueDateObj = /^\d{4}-\d{2}-\d{2}$/.test(transaction.dueDate)
                          ? new Date(`${transaction.dueDate}T00:00:00`)
                          : new Date(transaction.dueDate);
                        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                        const daysUntilDue = Math.ceil((dueDateObj.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
                        const overdueDays = Math.max(0, -daysUntilDue);

                        return (
                          <div key={transaction.id} className={`p-5 transition-colors hover:bg-white/5 sm:p-6 ${isOverdue ? 'border-l-4 border-rose-500' : ''}`}>
                            <div className="flex flex-col gap-4 sm:flex-row">
                              <img
                                key={book?.isbn}
                                src={book?.isbn ? `https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg` : (book?.coverImage ?? '')}
                                alt={transaction.bookTitle}
                                className="h-36 w-full rounded-xl object-cover shadow-md sm:h-28 sm:w-20 sm:shrink-0"
                                onLoad={(e) => { const img = e.currentTarget; if (img.naturalWidth > 1) return; if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = `https://books.google.com/books/content?vid=ISBN${book?.isbn}&printsec=frontcover&img=1&zoom=1`; } else { img.src = book?.coverImage ?? ''; } }}
                                onError={(e) => { const img = e.currentTarget; if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = `https://books.google.com/books/content?vid=ISBN${book?.isbn}&printsec=frontcover&img=1&zoom=1`; } else { img.src = book?.coverImage ?? ''; } }}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <h3 className="text-base font-semibold text-slate-100">{transaction.bookTitle}</h3>
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-xs text-slate-500">ID: {transaction.bookId}</p>
                                      <button
                                        onClick={() => handleCopyBookId(transaction.bookId)}
                                        className="rounded p-0.5 text-cyan-300 hover:text-cyan-300 hover:bg-cyan-500/10 transition-all"
                                        title="Copy Book ID"
                                      >
                                        {copiedBookId === transaction.bookId ? (
                                          <Check className="h-3 w-3" />
                                        ) : (
                                          <Copy className="h-3 w-3" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  {transaction.status === 'return_pending' ? (
                                    <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-400">Return Pending</span>
                                  ) : isOverdue ? (
                                    <span className="rounded-full bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-400">Overdue {overdueDays}d</span>
                                  ) : daysUntilDue <= 3 ? (
                                    <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-400">Due in {daysUntilDue}d</span>
                                  ) : (
                                    <span className="rounded-full bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-300">{daysUntilDue}d left</span>
                                  )}
                                </div>
                                <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Borrowed</p>
                                    <div className="mt-1 flex items-center gap-1 text-xs text-slate-300">
                                      <Calendar className="h-3 w-3 text-cyan-300" />{transaction.borrowDate}
                                    </div>
                                  </div>
                                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Due</p>
                                    <div className={`mt-1 flex items-center gap-1 text-xs ${isOverdue ? 'font-semibold text-rose-400' : 'text-slate-300'}`}>
                                      <Clock className={`h-3 w-3 ${isOverdue ? 'text-rose-400' : 'text-cyan-300'}`} />{transaction.dueDate}
                                    </div>
                                  </div>
                                </div>
                                <div className="mb-3">
                                  {transaction.status === 'return_pending' ? (
                                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3">
                                      <div className="flex items-center gap-2">
                                        <Clock className="h-4 w-4 text-amber-400" />
                                        <div>
                                          <p className="text-xs font-medium text-amber-300">Return Submitted</p>
                                          <p className="text-[10px] text-amber-400/80">Awaiting librarian confirmation since {transaction.returnRequestedAt}</p>
                                        </div>
                                      </div>
                                    </div>
                                  ) : (() => {
                                    const borrowD = new Date(`${transaction.borrowDate}T00:00:00`);
                                    const dueD = new Date(`${transaction.dueDate}T00:00:00`);
                                    const totalDays = Math.max(1, Math.round((dueD.getTime() - borrowD.getTime()) / 86400000));
                                    const elapsedDays = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - borrowD.getTime()) / 86400000);
                                    const pct = Math.min(100, Math.max(0, (elapsedDays / totalDays) * 100));
                                    const barColor = isOverdue ? 'bg-rose-500' : daysUntilDue <= 3 ? 'bg-amber-500' : 'bg-gradient-to-r from-emerald-400 to-cyan-500';
                                    return (
                                      <>
                                        <div className="mb-1 flex items-center justify-between">
                                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Loan Period</span>
                                          <span className={`text-[10px] font-semibold ${isOverdue ? 'text-rose-400' : daysUntilDue <= 3 ? 'text-amber-400' : 'text-cyan-300'}`}>{isOverdue ? `${overdueDays}d overdue` : `${daysUntilDue}d remaining`}</span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-white/10">
                                          <div className={`h-2 rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                                        </div>
                                        <div className="mt-1 flex justify-between text-[10px] text-slate-600">
                                          <span>{transaction.borrowDate}</span>
                                          <span>{transaction.dueDate}</span>
                                        </div>
                                      </>
                                    );
                                  })()}
                                </div>
                                <div className="mb-3 rounded-xl border border-cyan-500/20 bg-emerald-500/5 p-2.5">
                                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                                    <Shield className="h-3 w-3" />Blockchain Hash
                                  </div>
                                  <p className="break-all font-mono text-[11px] text-slate-500">{transaction.blockchainHash}</p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {transaction.status !== 'returned' && transaction.status !== 'return_pending' && (
                                    <button onClick={() => setPendingReturnTransaction(transaction)} disabled={returningIds.has(transaction.id)} className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 transition-all hover:bg-white/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60">
                                      {returningIds.has(transaction.id) ? 'Returning...' : 'Return Book'}
                                    </button>
                                  )}
                                  {transaction.status === 'return_pending' && (
                                    <span className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-400">
                                      <Clock className="h-3.5 w-3.5" /> Awaiting librarian confirmation
                                    </span>
                                  )}
                                  {transaction.status !== 'returned' && transaction.status !== 'return_pending' && (transaction.renewalCount ?? 0) < 1 && (
                                    <button onClick={() => handleRenewLoan(transaction)} disabled={renewingIds.has(transaction.id)} className="flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 transition-all hover:bg-cyan-500/20 active:scale-95 disabled:opacity-60">
                                      <RefreshCw className="h-3.5 w-3.5" />{renewingIds.has(transaction.id) ? 'Renewing...' : 'Renew Loan'}
                                    </button>
                                  )}
                                  {transaction.status !== 'returned' && (transaction.renewalCount ?? 0) >= 1 && (
                                    <span className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-500">
                                      <RefreshCw className="h-3 w-3" /> Renewed
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {reservations.filter((r) => r.status === 'active' || r.status === 'notified').length > 0 && (
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                    <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-cyan-900/20 to-emerald-900/10 px-6 py-4">
                      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                        <Bookmark className="h-5 w-5 text-cyan-300" />
                        Reservations & Holds
                        <span className="ml-1 rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-300">{reservations.filter((r) => r.status === 'active' || r.status === 'notified').length}</span>
                      </h2>
                    </div>
                    <div className="divide-y divide-white/5">
                      {reservations.filter((r) => r.status === 'active' || r.status === 'notified').map((reservation) => (
                        <div key={reservation.id} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-white/5">
                          <div className="flex items-center gap-3">
                            {reservation.coverImage && <img src={reservation.coverImage} alt={reservation.bookTitle} className="h-12 w-9 rounded-lg object-cover shadow-sm" />}
                            <div>
                              <p className="text-sm font-semibold text-slate-100">{reservation.bookTitle}</p>
                              <p className="text-xs text-slate-500">Reserved {reservation.createdAt}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${reservation.status === 'notified' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-white/5 text-slate-400'}`}>
                              {reservation.status === 'notified' ? '✓ Ready!' : 'In queue'}
                            </span>
                            <button onClick={() => handleCancelReservation(reservation)} className="rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/10">Cancel</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {wishlist.length > 0 && (
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                    <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-rose-900/20 to-pink-900/10 px-6 py-4">
                      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                        <Heart className="h-5 w-5 fill-rose-400 text-rose-400" />
                        Reading Wishlist
                      </h2>
                      <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-400">{wishlist.length}</span>
                    </div>
                    <div className="divide-y divide-white/5">
                      {wishlist.map((item) => (
                        <div key={item.id} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-white/5">
                          <img src={`https://covers.openlibrary.org/b/isbn/${item.isbn}-M.jpg`} alt={item.bookTitle} className="h-12 w-9 rounded-lg object-cover shadow-sm" onError={(e) => { e.currentTarget.src = item.coverImage || ''; }} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-100">{item.bookTitle}</p>
                            <p className="text-xs text-slate-400">{item.author} · <span className="text-cyan-300">{item.genre}</span></p>
                          </div>
                          <button onClick={() => removeFromWishlist(item.id).then(() => toast.success('Removed from wishlist.'))} className="shrink-0 rounded-xl p-2 text-rose-400 transition-all hover:bg-rose-500/10 hover:text-rose-300">
                            <Heart className="h-4 w-4 fill-current" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'wishlist' && (
              <div className="space-y-5">
                {wishlist.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#1E293B] py-16">
                    <Heart className="mb-3 h-10 w-10 text-slate-600" />
                    <p className="font-medium text-slate-400">Your wishlist is empty</p>
                    <p className="mt-1 text-sm text-slate-500">Browse books and ♡ them to add here</p>
                    <button onClick={() => setActiveTab('available')} className="mt-4 rounded-xl bg-cyan-500/20 px-4 py-2 text-sm font-semibold text-cyan-300 transition-all hover:bg-emerald-500/30 active:scale-95">Browse Books</button>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                    <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-rose-900/20 to-pink-900/10 px-6 py-4">
                      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                        <Heart className="h-5 w-5 fill-rose-400 text-rose-400" />
                        Reading Wishlist
                      </h2>
                      <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-400">{wishlist.length}</span>
                    </div>
                    <div className="divide-y divide-white/5">
                      {wishlist.map((item) => (
                        <div key={item.id} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-white/5">
                          <img src={`https://covers.openlibrary.org/b/isbn/${item.isbn}-M.jpg`} alt={item.bookTitle} className="h-12 w-9 rounded-lg object-cover shadow-sm" onError={(e) => { e.currentTarget.src = item.coverImage || ''; }} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-100">{item.bookTitle}</p>
                            <p className="text-xs text-slate-400">{item.author} · <span className="text-cyan-300">{item.genre}</span></p>
                          </div>
                          <button onClick={() => removeFromWishlist(item.id).then(() => toast.success('Removed from wishlist.'))} className="shrink-0 rounded-xl p-2 text-rose-400 transition-all hover:bg-rose-500/10 hover:text-rose-300">
                            <Heart className="h-4 w-4 fill-current" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                <div className="flex flex-col gap-3 border-b border-white/5 bg-gradient-to-r from-cyan-900/20 to-emerald-900/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                    <Shield className="h-5 w-5 text-cyan-300" />
                    Borrowing History
                    <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-300">Blockchain Verified</span>
                  </h2>
                  <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-slate-400">{borrowerTransactions.length} transactions</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px]">
                    <thead>
                      <tr className="bg-white/5">
                        <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Book Title</th>
                        <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Borrow Date</th>
                        <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Due Date</th>
                        <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Return Date</th>
                        <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Status</th>
                        <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Blockchain Hash</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {borrowerTransactions.map((transaction) => (
                        <tr key={transaction.id} className="transition-colors hover:bg-white/5">
                          <td className="px-5 py-4 text-sm font-medium text-slate-200">{transaction.bookTitle}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-400">{transaction.borrowDate} {transaction.borrowTime}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-400">{transaction.dueDate}</td>
                          <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-400">{transaction.returnDate || '—'}</td>
                          <td className="whitespace-nowrap px-5 py-4">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              transaction.status === 'borrowed' ? 'bg-cyan-500/20 text-cyan-300'
                              : transaction.status === 'returned' ? 'bg-cyan-500/20 text-cyan-300'
                              : 'bg-rose-500/20 text-rose-400'
                            }`}>{transaction.status}</span>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-1.5">
                              <Shield className="h-3.5 w-3.5 text-cyan-300" />
                              <span className="font-mono text-[11px] text-slate-500">{transaction.blockchainHash.slice(0, 22)}...</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center gap-3 border-t border-white/5 bg-emerald-900/10 px-6 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-md">
                    <Shield className="h-4 w-4 text-white" />
                  </div>
                  <p className="text-xs text-slate-400">Every transaction is cryptographically hashed and stored on the blockchain — tamper-proof and fully transparent.</p>
                </div>
              </div>
            )}

            {activeTab === 'report' && (
              <div className="space-y-6">
                <div className="overflow-hidden rounded-2xl border border-amber-500/20 bg-[#1E293B] shadow-sm">
                  <div className="flex items-center gap-3 border-b border-amber-500/10 bg-gradient-to-r from-amber-900/20 to-orange-900/10 px-6 py-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20">
                      <TriangleAlert className="h-5 w-5 text-amber-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-slate-100">Report Lost / Damaged Book</h2>
                      <p className="text-xs text-slate-500">Submit a report so the library can process the issue and record a fine if needed.</p>
                    </div>
                  </div>
                  <div className="p-6">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Book Title</label>
                        <input value={reportForm.bookTitle} onChange={(e) => setReportForm((prev) => ({ ...prev, bookTitle: e.target.value }))} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20" placeholder="Enter the book title" />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Book ID</label>
                        <input value={reportForm.bookId} onChange={(e) => setReportForm((prev) => ({ ...prev, bookId: e.target.value }))} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20" placeholder="Enter the book ID" />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Issue Type</label>
                        <select value={reportForm.issueType} onChange={(e) => { const issueType = e.target.value as ReportForm['issueType']; setReportForm((prev) => ({ ...prev, issueType, estimatedFee: issueType === 'lost' ? 500 : 250 })); }} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-300 transition-all focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20">
                          <option value="lost" className="bg-[#1E293B]">Lost</option>
                          <option value="damaged" className="bg-[#1E293B]">Damaged</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Estimated Fee (₱)</label>
                        <input type="number" value={reportForm.estimatedFee} readOnly className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20 opacity-70" min="0" />
                      </div>
                    </div>
                    <div className="mt-4">
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Details</label>
                      <textarea value={reportForm.details} onChange={(e) => setReportForm((prev) => ({ ...prev, details: e.target.value }))} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-amber-500/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20" rows={4} placeholder="Describe what happened..." />
                    </div>
                    <div className="mt-5 flex gap-3">
                      <button onClick={() => createFine(reportForm)} className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-amber-500/20 transition-all hover:from-amber-400 hover:to-orange-400 active:scale-95">Submit Report</button>
                      <button onClick={() => setReportForm({ bookTitle: '', bookId: '', issueType: 'lost', details: '', estimatedFee: 0 })} className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Reset</button>
                    </div>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                  <div className="border-b border-white/5 px-6 py-4">
                    <h3 className="text-sm font-semibold text-slate-300">Reported Issues</h3>
                  </div>
                  <div className="divide-y divide-white/5">
                    {fines.length === 0 ? (
                      <p className="px-6 py-8 text-sm text-slate-500">No lost or damaged book reports yet.</p>
                    ) : (
                      fines.map((fine) => (
                        <div key={fine.id} className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-white/5 transition-colors">
                          <div>
                            <p className="text-sm font-semibold text-slate-100">{fine.bookTitle}</p>
                            <p className="text-xs text-slate-500">{fine.reason}</p>
                          </div>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${fine.status === 'paid' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-amber-500/20 text-amber-400'}`}>{fine.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'fines' && (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                  <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-slate-800/60 to-teal-900/20 px-6 py-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-100">Fines & Payments</h2>
                      <p className="text-xs text-slate-500">Review outstanding fines and process payments</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Outstanding</p>
                      <p className="text-lg font-bold text-rose-400">₱{fines.filter((f) => f.status === 'unpaid').reduce((s, f) => s + f.amount, 0).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="divide-y divide-white/5">
                    {fines.length === 0 ? (
                      <div className="py-12 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/10">
                          <CheckCircle className="h-6 w-6 text-cyan-300" />
                        </div>
                        <p className="font-medium text-slate-400">No fines</p>
                        <p className="mt-1 text-sm text-slate-500">Your account is in good standing</p>
                      </div>
                    ) : (
                      fines.map((fine) => (
                        <div key={fine.id} className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-white/5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="truncate text-sm font-semibold text-slate-100">{fine.bookTitle}</h3>
                              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${fine.status === 'paid' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-rose-500/20 text-rose-400'}`}>{fine.status}</span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">{fine.reason}</p>
                            <p className="mt-1 text-sm font-bold text-slate-300">₱{fine.amount.toLocaleString()}</p>
                          </div>
                          {fine.status === 'unpaid' && (
                            <button onClick={() => setPaymentTarget(fine)} className="shrink-0 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95">
                              Pay Now
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {showNotificationPanel && (
              <div className="space-y-6">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                  <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-cyan-900/20 to-emerald-900/10 px-6 py-4">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                      <Bell className="h-5 w-5 text-cyan-300" />
                      Notifications
                      {unreadNotificationCount > 0 && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-300">{unreadNotificationCount}</span>}
                    </h2>
                    {unreadNotificationCount > 0 && (
                      <button onClick={handleMarkAllNotificationsRead} className="text-xs font-semibold text-cyan-300 transition-colors hover:text-cyan-300">Mark all read</button>
                    )}
                  </div>
                  <div className="divide-y divide-white/5">
                    {notifications.length === 0 && libraryNotifications.filter((n) => !n.dismissed).length === 0 ? (
                      <div className="py-12 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5">
                          <Bell className="h-6 w-6 text-slate-600" />
                        </div>
                        <p className="text-sm font-medium text-slate-400">All caught up!</p>
                        <p className="mt-1 text-xs text-slate-600">No notifications</p>
                      </div>
                    ) : (
                      <>
                        {(() => {
                          const active = libraryNotifications.filter((n) => !n.dismissed);
                          const getGroup = (dateStr: string) => {
                            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                            const d = new Date(dateStr);
                            const diff = Math.floor((today.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
                            if (diff === 0) return 'Today';
                            if (diff === 1) return 'Yesterday';
                            if (diff <= 7) return 'This Week';
                            return 'Earlier';
                          };
                          const groups = ['Today', 'Yesterday', 'This Week', 'Earlier'];
                          return groups.map((group) => {
                            const items = active.filter((n) => getGroup(n.createdAt) === group);
                            if (items.length === 0) return null;
                            return (
                              <div key={group}>
                                <div className="px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-600 bg-white/[0.02]">{group}</div>
                                {items.map((n) => (
                          <div
                            key={n.id}
                            className={`flex items-start gap-4 px-5 py-4 transition-colors ${
                              n.isRead
                                ? 'opacity-60 hover:bg-white/5'
                                : 'cursor-pointer border-l-2 border-emerald-500/60 bg-emerald-500/5 hover:bg-cyan-500/10'
                            }`}
                            onClick={() => { if (!n.isRead) void markNotificationRead(n.id); }}
                            role={!n.isRead ? 'button' : undefined}
                            tabIndex={!n.isRead ? 0 : undefined}
                            onKeyDown={!n.isRead ? (e) => { if (e.key === 'Enter') void markNotificationRead(n.id); } : undefined}
                          >
                            <div className="relative shrink-0">
                              <div className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ${
                                n.type === 'borrow_approved' ? 'bg-cyan-500/20' : n.type === 'borrow_rejected' ? 'bg-rose-500/20' : 'bg-teal-500/20'
                              }`}>
                                {n.type === 'borrow_approved' ? <CheckCircle className="h-5 w-5 text-cyan-300" /> :
                                 n.type === 'borrow_rejected' ? <X className="h-5 w-5 text-rose-400" /> :
                                 <BookOpen className="h-5 w-5 text-cyan-400" />}
                              </div>
                              {!n.isRead && (
                                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-[#1E293B]" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className={`text-sm font-semibold ${n.isRead ? 'text-slate-500' : 'text-slate-100'}`}>{n.title}</p>
                                {!n.isRead && <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-cyan-300">New</span>}
                              </div>
                              <p className={`mt-0.5 text-sm leading-relaxed ${n.isRead ? 'text-slate-500' : 'text-slate-300'}`}>{n.message}</p>
                              <p className="mt-1 text-xs text-slate-600">{n.createdAt}</p>
                              {!n.isRead && <p className="mt-1 text-[10px] text-cyan-400/80">Click to mark as read</p>}
                              {n.type === 'borrow_approved' && n.receiptId && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setReceiptNotif(n); }}
                                  className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition-all hover:bg-cyan-500/20 active:scale-95"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  View Receipt
                                </button>
                              )}
                              {(n.type === 'return_confirmed' || n.showBorrowAnotherButton) && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setActiveTab('available'); }}
                                  className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition-all hover:bg-cyan-500/20 active:scale-95"
                                >
                                  <BookOpen className="h-3.5 w-3.5" />
                                  Borrow Another Book
                                </button>
                              )}
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); void dismissLibraryNotification(n.id); }}
                              className="shrink-0 rounded-lg p-1.5 text-slate-600 transition-all hover:bg-rose-500/10 hover:text-rose-400"
                              aria-label="Remove notification"
                              title="Remove"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                                ))}
                              </div>
                            );
                          });
                        })()}
                        {notifications.map((notification) => (
                          <div
                            key={notification.id}
                            className="flex cursor-pointer items-start gap-4 border-l-2 border-amber-500/40 bg-amber-500/5 px-5 py-4 transition-colors hover:bg-amber-500/10"
                            onClick={() => void handleDismissNotification(notification.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => { if (e.key === 'Enter') void handleDismissNotification(notification.id); }}
                          >
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 shadow-sm">
                              <notification.icon className="h-5 w-5 text-amber-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium text-slate-200">{notification.message}</p>
                                <span className="shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-400">New</span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600">{notification.time}</p>
                              <p className="mt-1 text-[10px] text-amber-600/80">Click to dismiss</p>
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); void handleDismissNotification(notification.id); }}
                              className="shrink-0 rounded-lg p-1.5 text-slate-600 transition-all hover:bg-rose-500/10 hover:text-rose-400"
                              aria-label="Remove notification"
                              title="Remove"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                  <div className="border-b border-white/5 px-6 py-4">
                    <h3 className="text-sm font-semibold text-slate-300">Digital Membership Card</h3>
                  </div>
                  <div className="p-6">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-700 to-purple-800 p-6 text-white shadow-2xl">
                      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/5" />
                      <div className="pointer-events-none absolute -bottom-12 -left-12 h-40 w-40 rounded-full bg-white/5" />
                      <div className="relative">
                        <div className="mb-5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
                              <BookOpen className="h-4 w-4" />
                            </div>
                            <span className="text-sm font-bold tracking-widest">BLOCKLIB</span>
                          </div>
                          <span className="rounded-full border border-white/20 bg-white/15 px-3 py-0.5 text-[11px] font-semibold tracking-wider backdrop-blur-sm">MEMBER</span>
                        </div>
                        <div className="mb-6">
                          <p className="text-xl font-bold">{user?.displayName || user?.email}</p>
                          <p className="mt-0.5 font-mono text-sm text-emerald-200">{borrowerProfile?.membershipId || user?.membershipId}</p>
                        </div>
                        <div className="flex items-end justify-between gap-4">
                          <div className="space-y-2 text-sm">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">Email</p>
                              <p className="break-all text-white/90">{user?.email}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">Member Since</p>
                              <p className="text-white/90">{borrowerProfile?.joinDate || user?.joinDate || '—'}</p>
                            </div>
                          </div>
                          <div className="shrink-0 rounded-xl bg-white p-2 shadow-xl">
                            <img src={`https://api.qrserver.com/v1/create-qr-code/?size=90x90&data=${encodeURIComponent(borrowerProfile?.membershipId || user?.membershipId || user?.uid || '')}`} alt="Membership QR" className="h-[90px] w-[90px] rounded-lg" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {pendingReserveBook && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/30 to-teal-900/20 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                <Bookmark className="h-5 w-5 text-cyan-300" />
              </div>
              <h3 className="text-base font-semibold text-slate-100">Reserve Book</h3>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-300">Reserve <span className="font-semibold text-white">{pendingReserveBook.title}</span>?</p>
              <p className="mt-1 text-xs text-slate-500">You'll be notified when it becomes available for pickup.</p>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setPendingReserveBook(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
              <button onClick={() => handleReserveBook(pendingReserveBook)} className="flex-1 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95">Reserve</button>
            </div>
          </div>
        </div>
      )}

      {pendingBorrowBook && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/30 to-teal-900/20 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-transparent p-1">
                <img src="/B-LMS Logo.png" alt="BlockLib" className="h-full w-full object-contain drop-shadow-lg rounded-xl" style={{imageRendering: 'auto', WebkitFontSmoothing: 'antialiased'}} />
              </div>
              <h3 className="text-base font-semibold text-slate-100">Confirm Borrow</h3>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-300">Request to borrow <span className="font-semibold text-white">{pendingBorrowBook.title}</span>?</p>
              <p className="mt-1 text-xs text-slate-500">A borrow request will be sent to the librarian for approval. You'll be notified once it's approved.</p>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setPendingBorrowBook(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
              <button onClick={confirmBorrowBook} disabled={txStatus.state === 'pending'} className="flex-1 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60">
                {txStatus.state === 'pending' ? 'Submitting...' : 'Send Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingReturnTransaction && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-slate-800/60 to-emerald-900/20 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                <CheckCircle className="h-5 w-5 text-cyan-300" />
              </div>
              <h3 className="text-base font-semibold text-slate-100">Confirm Return</h3>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-300">Return <span className="font-semibold text-white">{pendingReturnTransaction.bookTitle}</span>?</p>
              <p className="mt-1 text-xs text-slate-500">The return will be recorded on the blockchain immediately.</p>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setPendingReturnTransaction(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
              <button onClick={confirmReturnBook} disabled={txStatus.state === 'pending'} className="flex-1 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60">
                {txStatus.state === 'pending' ? 'Processing...' : 'Confirm Return'}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/30 to-teal-900/20 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                <CreditCard className="h-5 w-5 text-cyan-300" />
              </div>
              <h3 className="text-base font-semibold text-slate-100">Confirm Payment</h3>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-300">Pay fine for <span className="font-semibold text-white">{paymentTarget.bookTitle}</span>?</p>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3">
                <span className="text-sm text-slate-400">Amount due</span>
                <span className="text-lg font-bold text-cyan-300">₱{paymentTarget.amount.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setPaymentTarget(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
              <button onClick={() => payFine(paymentTarget.id)} className="flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-400 hover:to-teal-500 active:scale-95">Pay ₱{paymentTarget.amount.toLocaleString()}</button>
            </div>
          </div>
        </div>
      )}

      {txStatus.state === 'pending' && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-cyan-500/20 bg-[#1E293B]/90 px-5 py-3 shadow-xl shadow-black/30 backdrop-blur-xl">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          <p className="text-sm font-medium text-cyan-300">{txStatus.message ?? 'Processing transaction...'}</p>
        </div>
      )}

      {ratingTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="border-b border-white/5 bg-gradient-to-r from-amber-900/20 to-orange-900/10 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-100">Rate this Book</h3>
              <p className="mt-0.5 text-xs text-slate-500">{ratingTarget.bookTitle}</p>
            </div>
            <div className="px-6 py-5">
              <div className="mb-5 flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button key={s} onClick={() => setRatingValue(s)} className="transition-all duration-150 hover:scale-125 active:scale-110">
                    <Star className={`h-10 w-10 drop-shadow-sm ${s <= ratingValue ? 'fill-amber-400 text-amber-400' : 'text-slate-600 hover:text-amber-300'}`} />
                  </button>
                ))}
              </div>
              <textarea value={ratingReview} onChange={(e) => setRatingReview(e.target.value)} placeholder="Share your thoughts (optional)..." rows={3} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 outline-none transition-all focus:border-amber-500/50 focus:ring-2 focus:ring-amber-500/20" />
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => { setRatingTarget(null); setRatingValue(0); setRatingReview(''); }} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Skip</button>
              <button onClick={handleSubmitRating} disabled={ratingValue === 0} className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-amber-500/20 transition-all hover:from-amber-400 hover:to-orange-400 active:scale-95 disabled:opacity-50">Submit Rating</button>
            </div>
          </div>
        </div>
      )}

      {loanReceipt && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-emerald-900/30 to-teal-900/20 px-6 py-4">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                  <BookOpen className="h-5 w-5 text-cyan-300" />
                </div>
                <h3 className="text-base font-semibold text-slate-100">Loan Receipt</h3>
              </div>
              <button onClick={() => setLoanReceipt(null)} className="rounded-xl p-2 text-slate-500 transition-all hover:bg-white/10 hover:text-slate-300">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-6 py-5">
              <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <span className="shrink-0 text-slate-500">Book</span>
                  <span className="text-right font-semibold text-slate-200">{loanReceipt.bookTitle}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Borrower</span>
                  <span className="font-medium text-slate-300">{loanReceipt.borrowerName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Borrow Date</span>
                  <span className="font-medium text-slate-300">{loanReceipt.borrowDate}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Due Date</span>
                  <span className="font-bold text-rose-400">{loanReceipt.dueDate}</span>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs text-cyan-300">
                    <Shield className="h-3.5 w-3.5" />
                    <span className="font-semibold">Blockchain Hash</span>
                  </div>
                  <p className="break-all font-mono text-[11px] text-slate-500">{loanReceipt.blockchainHash}</p>
                </div>
              </div>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setLoanReceipt(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Close</button>
              <button onClick={() => window.print()} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95">
                <Printer className="h-4 w-4" />Print
              </button>
            </div>
          </div>
        </div>
      )}

      {detailBook && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0" onClick={() => setDetailBook(null)}>
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/60" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              <img
                src={`https://covers.openlibrary.org/b/isbn/${detailBook.isbn}-L.jpg`}
                alt={detailBook.title}
                className="h-48 w-full object-cover object-top"
                onError={(e) => { e.currentTarget.src = detailBook.coverImage; }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1E293B] via-[#1E293B]/40 to-transparent" />
              <button onClick={() => setDetailBook(null)} className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/60">
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-0 left-0 p-5">
                <h2 className="text-xl font-bold text-white leading-tight">{detailBook.title}</h2>
                <p className="mt-0.5 text-sm text-slate-300">by {detailBook.author}</p>
              </div>
            </div>
            <div className="p-5">
              <div className="mb-4 flex flex-wrap gap-2">
                <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">{detailBook.genre}</span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-slate-400">{detailBook.publishedYear}</span>
                {detailBook.isbn && <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-xs text-slate-500">ISBN {detailBook.isbn}</span>}
              </div>
              <div className="mb-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Available</p>
                  <p className={`mt-1 text-2xl font-bold ${detailBook.availableCopies > 0 ? 'text-cyan-300' : 'text-rose-400'}`}>{detailBook.availableCopies}</p>
                  <p className="text-[10px] text-slate-600">of {detailBook.totalCopies} copies</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Availability</p>
                  <div className="mt-2 h-2 w-full rounded-full bg-white/10">
                    <div className="h-2 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-500" style={{ width: `${(detailBook.availableCopies / detailBook.totalCopies) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">{Math.round((detailBook.availableCopies / detailBook.totalCopies) * 100)}% free</p>
                </div>
              </div>
              {detailBook.description && <p className="mb-4 text-sm leading-relaxed text-slate-400">{detailBook.description}</p>}
              <div className="flex gap-3">
                <button onClick={() => setDetailBook(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Close</button>
                {detailBook.availableCopies > 0 ? (
                  <button onClick={() => { setPendingBorrowBook(detailBook); setDetailBook(null); }} className="flex-1 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95">Request to Borrow</button>
                ) : (
                  <button onClick={() => { setPendingReserveBook(detailBook); setDetailBook(null); }} className="flex-1 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-teal-500/20 transition-all hover:from-teal-500 hover:to-cyan-500 active:scale-95">Reserve Book</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0F172A]/95 pb-safe backdrop-blur-2xl sm:hidden">
        <div className="grid grid-cols-4">
          {[
            { id: 'available', label: 'Browse', icon: BookOpen },
            { id: 'mybooks', label: 'My Books', icon: BookMarked },
            { id: 'wishlist', label: 'Wishlist', icon: Heart },
            { id: 'fines', label: 'Fines', icon: CreditCard, badge: fines.filter((f) => f.status === 'unpaid').length || undefined },
          ].map(({ id, label, icon: Icon, badge }) => (
            <button key={id} onClick={() => setActiveTab(id as any)} className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${ activeTab === id ? 'text-cyan-300' : 'text-slate-500 hover:text-slate-300' }`}>
              <div className="relative">
                <Icon className="h-5 w-5" />
                {(badge ?? 0) > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-500 text-[8px] font-bold text-white">{badge! > 9 ? '9+' : badge}</span>}
              </div>
              {label}
            </button>
          ))}
        </div>
      </nav>

      {receiptNotif && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0" onClick={() => setReceiptNotif(null)}>
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-emerald-900/30 to-teal-900/20 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                  <FileText className="h-5 w-5 text-cyan-300" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Borrow Receipt</h3>
                  <p className="font-mono text-[10px] text-slate-500">{receiptNotif.receiptId ?? receiptNotif.id}</p>
                </div>
              </div>
              <button onClick={() => setReceiptNotif(null)} className="rounded-xl p-2 text-slate-500 transition-all hover:bg-white/10 hover:text-slate-300">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[72vh] overflow-y-auto px-6 py-5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.1)_transparent]">
              <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/10 py-3">
                <CheckCircle className="h-4 w-4 text-cyan-300" />
                <span className="text-sm font-semibold text-cyan-300">Borrow Request Approved</span>
                <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300">Official</span>
              </div>
              <div className="space-y-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Borrower</p>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Full Name</span>
                    <span className="font-semibold text-slate-200">{receiptNotif.borrowerName ?? userName}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Book Details</p>
                  <div className="flex items-start justify-between gap-3 text-sm mb-2">
                    <span className="shrink-0 text-slate-500">Title</span>
                    <span className="text-right font-semibold text-slate-200">{receiptNotif.bookTitle}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Author</span>
                    <span className="font-medium text-slate-300">{receiptNotif.bookAuthor ?? '—'}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Borrow Date</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-cyan-300" />
                      <p className="text-sm font-bold text-slate-200">{receiptNotif.borrowDate ?? '—'}</p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Due Date</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-rose-400" />
                      <p className="text-sm font-bold text-rose-400">{receiptNotif.dueDate ?? '—'}</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Approval Details</p>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">Approved By</span>
                      <span className="font-semibold text-slate-200">{receiptNotif.approvedBy ?? 'Librarian'}</span>
                    </div>
                    <div className="flex items-start justify-between gap-3 text-sm">
                      <span className="shrink-0 text-slate-500">Approved At</span>
                      <span className="text-right font-medium text-slate-300">{receiptNotif.approvedAt ? new Date(receiptNotif.approvedAt).toLocaleString() : receiptNotif.createdAt}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">Status</span>
                      <span className="flex items-center gap-1.5 rounded-full bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-300">
                        <CheckCircle className="h-3 w-3" /> Approved
                      </span>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">Transaction IDs</p>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="shrink-0 text-slate-500">Receipt ID</span>
                      <span className="truncate font-mono text-[11px] text-cyan-300">{receiptNotif.receiptId ?? receiptNotif.id}</span>
                    </div>
                    {receiptNotif.transactionId && (
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="shrink-0 text-slate-500">Transaction</span>
                        <span className="truncate font-mono text-[11px] text-slate-400">{receiptNotif.transactionId}</span>
                      </div>
                    )}
                  </div>
                </div>
                {receiptNotif.receiptId && (
                  <div className="flex items-center justify-center gap-4 rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="rounded-xl bg-white p-2 shadow-lg">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=90x90&data=${encodeURIComponent(JSON.stringify({ receiptId: receiptNotif.receiptId, transactionId: receiptNotif.transactionId ?? '', book: receiptNotif.bookTitle ?? '', borrower: receiptNotif.borrowerName ?? '' }))}`}
                        alt="Receipt QR"
                        className="h-[90px] w-[90px] rounded-lg"
                      />
                    </div>
                    <div className="max-w-[140px]">
                      <p className="text-xs font-semibold text-slate-400">Verification QR Code</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">Scan to verify the authenticity of this receipt</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setReceiptNotif(null)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">
                Close
              </button>
              <button
                onClick={() => handleDownloadReceiptPDF(receiptNotif)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/15 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-rose-900/30 to-red-900/20 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20">
                <LogOut className="h-5 w-5 text-rose-400" />
              </div>
              <h3 className="text-base font-semibold text-slate-100">Confirm Logout</h3>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-400">Are you sure you want to sign out of your account?</p>
            </div>
            <div className="flex gap-3 border-t border-white/5 px-6 py-4">
              <button onClick={() => setShowLogoutConfirm(false)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
              <button onClick={handleLogout} className="flex-1 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-rose-500/20 transition-all hover:from-rose-400 hover:to-red-500 active:scale-95">Sign Out</button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
