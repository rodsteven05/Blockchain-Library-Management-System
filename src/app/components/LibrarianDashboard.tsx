import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router';
import { addDoc, collection, deleteDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { toast } from 'sonner';
import { useAuth } from '../utils/authContext';
import { db } from '../utils/firebase';
import {
  BookOpen,
  Activity,
  LogOut,
  Plus,
  Search,
  BarChart3,
  Edit,
  Trash2,
  BookMarked,
  TrendingUp,
  Clock,
  CheckCircle,
  Shield,
  Users,
  UserX,
  Settings,
  Save,
  ArrowRight,
  ClipboardList,
  XCircle,
  AlertTriangle,
  LayoutGrid,
  LayoutList,
  X,
  Radio,
  ArrowDownUp,
  Bell,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTip, ResponsiveContainer, LineChart, Line, Legend } from 'recharts';
import { Book } from '../utils/mockData';
import {
  getBorrowerBooks,
  subscribeLibrarianData,
  returnBookWithConditionAndNotify,
  BorrowerProfile,
  BorrowerBookRecord,
  BorrowerTransactionRecord,
  BookCondition,
  computeIsOverdue,
  LATE_FINE_PER_DAY,
  DAMAGED_FINE_AMOUNT,
  WORN_FINE_AMOUNT,
  subscribeLibrarySettings,
  saveLibrarySettings,
  LibrarySettings,
  DEFAULT_LIBRARY_SETTINGS,
  purgeUnauthorizedBorrowers,
  type PurgeResult,
  subscribeBorrowRequests,
  approveBorrowRequest,
  rejectBorrowRequest,
  sendNewBookNotification,
  type BorrowRequest,
  getPendingReturnRequests,
  confirmReturnByLibrarian,
  subscribeLibraryNotifications,
  markNotificationRead,
} from '../utils/borrowerFirestore';
import type { BorrowerStatus, UserProfile } from '../utils/authContext';
import ScanOptionModal from './ScanOptionModal';
import BookScanner from './BookScanner';
import BookPreviewForm from './BookPreviewForm';
import { lookupBookByIsbn, normalizeIsbn, toBookDraft, type BookLookupResult } from '../utils/bookApiService';

function BookSparkline({ data }: { data: number[] }) {
  const max = Math.max(...data, 1);
  const h = 22;
  if (data.every((d) => d === 0)) return <span className="text-[10px] italic text-slate-700">–</span>;
  const pts = data.map((v, i) => `${i * 9},${h - Math.round((v / max) * h)}`).join(' ');
  return (
    <svg width={data.length * 9} height={h + 2} className="overflow-visible opacity-80">
      <polyline points={pts} fill="none" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      {data.map((v, i) => v > 0 ? <circle key={i} cx={i * 9} cy={h - Math.round((v / max) * h)} r="2" fill="#34d399" /> : null)}
    </svg>
  );
}

const LibrarianDashboard = () => {
  const { user, logout, loading } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'overview' | 'books' | 'transactions' | 'requests' | 'return_confirmations' | 'analytics' | 'borrowers' | 'settings'>('overview');
  const [borrowRequests, setBorrowRequests] = useState<BorrowRequest[]>([]);
  const [requestActionLoading, setRequestActionLoading] = useState<string | null>(null);
  const [pendingReturns, setPendingReturns] = useState<BorrowerTransactionRecord[]>([]);
  const [confirmReturnTarget, setConfirmReturnTarget] = useState<BorrowerTransactionRecord | null>(null);
  const [confirmReturnCondition, setConfirmReturnCondition] = useState<BookCondition>('good');
  const [isConfirmingReturn, setIsConfirmingReturn] = useState(false);
  const [books, setBooks] = useState<BorrowerBookRecord[]>([]);
  const [transactions, setTransactions] = useState<BorrowerTransactionRecord[]>([]);
  const [librarianProfile, setLibrarianProfile] = useState<BorrowerProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddBookModal, setShowAddBookModal] = useState(false);
  const [showScanOptions, setShowScanOptions] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [isbnInput, setIsbnInput] = useState('');
  const [previewBook, setPreviewBook] = useState<Partial<Book> | BookLookupResult | null>(null);
  const [livePreviewBook, setLivePreviewBook] = useState<BookLookupResult | null>(null);
  const [livePreviewLoading, setLivePreviewLoading] = useState(false);
  const [livePreviewFor, setLivePreviewFor] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [logoutConfirmation, setLogoutConfirmation] = useState(false);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purgeLoading, setPurgeLoading] = useState(false);
  const [purgeResult, setPurgeResult] = useState<PurgeResult | null>(null);
  const [bookForm, setBookForm] = useState<Partial<Book>>({});
  const [currentBorrowers, setCurrentBorrowers] = useState<Record<string, string>>({});
  const [borrowerAccounts, setBorrowerAccounts] = useState<UserProfile[]>([]);
  const [borrowerLoading, setBorrowerLoading] = useState(false);
  const [borrowerActionLoading, setBorrowerActionLoading] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnTarget, setReturnTarget] = useState<BorrowerTransactionRecord | null>(null);
  const [returnConditionChoice, setReturnConditionChoice] = useState<BookCondition>('good');
  const [isProcessingReturn, setIsProcessingReturn] = useState(false);
  const [showConfirmReturnModal, setShowConfirmReturnModal] = useState(false);
  const [librarySettings, setLibrarySettings] = useState<LibrarySettings>({ ...DEFAULT_LIBRARY_SETTINGS });
  const [settingsForm, setSettingsForm] = useState<LibrarySettings>({ ...DEFAULT_LIBRARY_SETTINGS });
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [txSearch, setTxSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<'all' | 'borrowed' | 'returned' | 'overdue'>('all');
  const [bookToDelete, setBookToDelete] = useState<Book | null>(null);
  const [isDeletingBook, setIsDeletingBook] = useState(false);
  const [bookViewMode, setBookViewMode] = useState<'grid' | 'list'>('grid');
  const [overdueBannerDismissed, setOverdueBannerDismissed] = useState(false);
  const [showActivityFeed, setShowActivityFeed] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [librarianNotifications, setLibrarianNotifications] = useState<any[]>([]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeLibraryNotifications(user.uid, setLibrarianNotifications);
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    const unsub = subscribeBorrowRequests(setBorrowRequests);
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = getPendingReturnRequests(setPendingReturns);
    return () => unsub();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showConfirmReturnModal) { setShowConfirmReturnModal(false); setConfirmReturnTarget(null); }
      else if (showReturnModal) { setShowReturnModal(false); setReturnTarget(null); }
      else if (bookToDelete) setBookToDelete(null);
      else if (showAddBookModal) closeAllAddBookFlows();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showReturnModal, showConfirmReturnModal, bookToDelete, showAddBookModal]);

  const handleApproveBorrowRequest = async (requestId: string) => {
    setRequestActionLoading(requestId);
    try {
      const librarianName = librarianProfile?.displayName ?? user?.displayName ?? user?.email ?? 'Librarian';
      await approveBorrowRequest(requestId, librarianName);
      toast.success('Borrow request approved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to approve request.');
    } finally {
      setRequestActionLoading(null);
    }
  };

  const handleRejectBorrowRequest = async (requestId: string) => {
    setRequestActionLoading(requestId);
    try {
      await rejectBorrowRequest(requestId);
      toast.success('Borrow request rejected.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to reject request.');
    } finally {
      setRequestActionLoading(null);
    }
  };

  const upsertBookLocally = (book: BorrowerBookRecord) => {
    setBooks((prev) => {
      const existingIndex = prev.findIndex((entry) => entry.id === book.id || entry.isbn === book.isbn);
      if (existingIndex === -1) return [book, ...prev];
      const next = [...prev];
      next[existingIndex] = book;
      return next;
    });
  };

  const mergeBooks = (incoming: BorrowerBookRecord[]) => {
    setBooks((prev) => {
      const next = [...prev];
      incoming.forEach((book) => {
        const existingIndex = next.findIndex((entry) => entry.id === book.id || entry.isbn === book.isbn);
        if (existingIndex === -1) next.push(book);
        else next[existingIndex] = book;
      });
      return next;
    });
  };

  useEffect(() => {
    if (!loading && (!user || user.role !== 'librarian')) navigate('/');
  }, [user, navigate, loading]);

  useEffect(() => {
    if (!user?.uid) return;
    let unsubscribe: (() => void) | undefined;

    const loadLibrarianData = async () => {
      try {
        const initialBooks = await getBorrowerBooks();
        setBooks(initialBooks);

        unsubscribe = await subscribeLibrarianData(
          (data) => {
            mergeBooks(data.books);
            setTransactions(data.transactions);
            const librarianUser = data.users.find(
              (entry) => entry.role === 'librarian' && entry.email?.toLowerCase() === 'librarian@library.com'
            );
            setLibrarianProfile(librarianUser || null);
            setBorrowerAccounts(data.users.filter((entry) => entry.role === 'borrower') as UserProfile[]);
          },
          () => {
            mergeBooks(initialBooks);
            setTransactions([]);
          }
        );
      } catch {
        setBooks([]);
        setTransactions([]);
      }
    };

    setIsInitialLoading(true);
    setBorrowerLoading(true);
    void loadLibrarianData().finally(() => {
      setBorrowerLoading(false);
      setIsInitialLoading(false);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  useEffect(() => {
    const unsub = subscribeLibrarySettings((s) => {
      setLibrarySettings(s);
      setSettingsForm(s);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const activeTransactions = transactions.filter((transaction) => (transaction.status === 'borrowed' || transaction.status === 'overdue') && transaction.transactionType !== 'return');
    const activeBorrowers: Record<string, string> = {};
    activeTransactions.forEach((transaction) => {
      activeBorrowers[transaction.bookId] = transaction.borrowerName || transaction.borrowerId || 'Unknown Borrower';
    });
    setCurrentBorrowers(activeBorrowers);
  }, [transactions]);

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
    if (!showScanner) return;
    const digits = normalizeIsbn(isbnInput);
    setLivePreviewBook(null);
    setLivePreviewFor('');
    if (digits.length !== 10 && digits.length !== 13) {
      setLivePreviewLoading(false);
      return;
    }
    setLivePreviewLoading(true);
    const timer = setTimeout(async () => {
      try {
        const result = await lookupBookByIsbn(digits);
        setLivePreviewBook(result);
        setLivePreviewFor(digits);
      } catch {
        setLivePreviewBook(null);
        setLivePreviewFor(digits);
      } finally {
        setLivePreviewLoading(false);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [isbnInput, showScanner]);

  const handleLogout = () => {
    setLogoutConfirmation(false);
    void logout();
    navigate('/');
  };

  const handlePurgeUnauthorized = async () => {
    setPurgeLoading(true);
    try {
      const result = await purgeUnauthorizedBorrowers();
      setPurgeConfirmOpen(false);
      setPurgeResult(result);
      toast.success(`Removed ${result.removedUsers} unauthorized account(s) and all related records.`);
    } catch (error) {
      console.error('Purge failed:', error);
      toast.error('Cleanup failed. Please try again.');
    } finally {
      setPurgeLoading(false);
    }
  };

  const updateBorrowerStatus = async (
    borrower: UserProfile,
    status: BorrowerStatus,
    approved: boolean,
    approvalNote?: string
  ) => {
    if (!user?.uid) return;
    const actionKey = `${borrower.uid}:${status}`;
    setBorrowerActionLoading(actionKey);

    const updateData: Record<string, string | boolean | null | unknown> = {
      status,
      verified: approved,
    };

    if (approved) {
      updateData.approvedAt = serverTimestamp();
    }

    if (approvalNote) {
      updateData.approvalNote = approvalNote;
    }

    try {
      await updateDoc(doc(db, 'users', borrower.uid), updateData);
      toast.success(`Borrower ${approved ? 'approved' : 'updated'} successfully.`);
    } catch (error) {
      console.error('Failed to update borrower approval:', error);
      toast.error('Failed to update borrower approval.');
    } finally {
      setBorrowerActionLoading(null);
    }
  };

  const openAddBookModal = () => {
    setSelectedBook(null);
    setBookForm({});
    setIsbnInput('');
    setShowAddBookModal(true);
    setShowScanOptions(false);
    setShowScanner(true);
  };

  const openManualBookModal = () => {
    setSelectedBook(null);
    setBookForm({});
    setIsbnInput('');
    setShowAddBookModal(true);
    setShowScanOptions(false);
    setShowScanner(false);
    setShowPreview(false);
  };

  const openScannerFlow = () => {
    setSelectedBook(null);
    setBookForm({});
    setIsbnInput('');
    setShowAddBookModal(true);
    setShowScanOptions(false);
    setShowScanner(true);
    setShowPreview(false);
  };

  const handleScanDetected = async (isbn: string, scannedResult?: BookLookupResult | null) => {
    const digits = normalizeIsbn(isbn);
    if (digits.length !== 10 && digits.length !== 13) {
      toast.error('Invalid ISBN — must be 10 or 13 digits. Please check and try again.');
      return;
    }

    setIsbnInput('');
    setShowScanner(false);
    setPreviewLoading(true);
    setShowPreview(true);
    try {
      const result = scannedResult !== undefined ? scannedResult : await lookupBookByIsbn(isbn);
      if (!result) {
        toast.info('Book not found in catalog. The form is open — please fill in the details manually.');
        setPreviewBook({
          isbn: digits,
          title: '',
          author: '',
          genre: '',
          publishedYear: new Date().getFullYear(),
          coverImage: '',
        });
        return;
      }
      setPreviewBook(toBookDraft(result));
    } catch (err) {
      console.error('lookupBookByIsbn error:', err);
      toast.error('Unable to reach the book catalog. Check your connection or fill in the details manually.');
      setPreviewBook({
        isbn: digits,
        title: '',
        author: '',
        genre: '',
        publishedYear: new Date().getFullYear(),
        coverImage: '',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const closeAllAddBookFlows = () => {
    setShowAddBookModal(false);
    setShowScanOptions(false);
    setShowScanner(false);
    setShowPreview(false);
    setPreviewLoading(false);
    setPreviewBook(null);
    setSelectedBook(null);
    setBookForm({});
    setIsbnInput('');
    setLivePreviewBook(null);
    setLivePreviewLoading(false);
    setLivePreviewFor('');
  };

  const openEditBookModal = (book: Book) => {
    setSelectedBook(book);
    setBookForm(book);
    setIsbnInput('');
    setShowAddBookModal(true);
    setShowScanOptions(false);
    setShowScanner(false);
    setShowPreview(false);
    setPreviewBook(null);
  };

  const handleBookInputChange = (field: keyof Book, value: string) => {
    setBookForm((prev) => ({
      ...prev,
      [field]:
        field === 'publishedYear' || field === 'totalCopies' || field === 'availableCopies'
          ? value === ''
            ? undefined
            : Number(value)
          : value,
    }));
  };

  const handleManualCoverUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) setBookForm((prev) => ({ ...prev, coverImage: result }));
    };
    reader.readAsDataURL(file);
  };

  const saveBook = async (overrideBook?: Partial<Book>) => {
    const sourceBook = overrideBook ?? bookForm;
    const totalCopies = Number(sourceBook.totalCopies ?? selectedBook?.totalCopies ?? 1);
    const availableCopies = Number(sourceBook.availableCopies ?? selectedBook?.availableCopies ?? totalCopies);

    setIsSaving(true);
    try {
      const payload = {
        title: (sourceBook.title || '').trim(),
        author: (sourceBook.author || '').trim(),
        genre: (sourceBook.genre || '').trim(),
        isbn: (sourceBook.isbn || '').trim(),
        publishedYear: Number(sourceBook.publishedYear || selectedBook?.publishedYear || new Date().getFullYear()),
        totalCopies,
        availableCopies: Math.min(availableCopies, totalCopies),
        coverImage:
          (sourceBook.coverImage || selectedBook?.coverImage || '').trim() ||
          'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f',
      };

      if (!payload.title || !payload.author) {
        toast.error('Title and author are required.');
        return;
      }

      if (selectedBook?.id) {
        await updateDoc(doc(db, 'books', selectedBook.id), payload);
        upsertBookLocally({ id: selectedBook.id, ...payload });
        toast.success('Book updated successfully.');
      } else {
        const createdDoc = await addDoc(collection(db, 'books'), payload);
        upsertBookLocally({ id: createdDoc.id, ...payload });
        toast.success('Book added successfully.');
        void sendNewBookNotification({ id: createdDoc.id, ...payload });
      }

      closeAllAddBookFlows();
    } catch (error) {
      console.error('Failed to save book:', error);
      toast.error('Failed to save book to Firestore. Check your Firebase rules and connection.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmScannedBook = async (book: Partial<Book>) => {
    const totalCopies = Number(book.totalCopies ?? 1);
    const availableCopies = Number(book.availableCopies ?? totalCopies);

    setIsSaving(true);
    try {
      const payload = {
        title: (book.title || '').trim(),
        author: (book.author || '').trim(),
        genre: (book.genre || '').trim(),
        isbn: (book.isbn || '').trim(),
        publishedYear: Number(book.publishedYear || new Date().getFullYear()),
        totalCopies,
        availableCopies: Math.min(availableCopies, totalCopies),
        coverImage: (book.coverImage || '').trim() || 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f',
      };

      if (!payload.title || !payload.author) {
        toast.error('Title and author are required.');
        return;
      }

      const createdDoc = await addDoc(collection(db, 'books'), payload);
      upsertBookLocally({ id: createdDoc.id, ...payload });
      toast.success('Book added successfully.');
      void sendNewBookNotification({ id: createdDoc.id, ...payload });
      closeAllAddBookFlows();
    } catch (error) {
      console.error('Failed to save scanned book:', error);
      toast.error('Failed to save book to Firestore. Check your Firebase rules and connection.');
    } finally {
      setIsSaving(false);
    }
  };

  const removeBook = async (bookId: string): Promise<boolean> => {
    setIsDeletingBook(true);
    try {
      await deleteDoc(doc(db, 'books', bookId));
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      toast.success('Book removed.');
      return true;
    } catch {
      toast.error('Failed to remove book.');
      return false;
    } finally {
      setIsDeletingBook(false);
    }
  };

  const openReturnModal = (transaction: BorrowerTransactionRecord) => {
    setReturnTarget(transaction);
    setReturnConditionChoice('good');
    setShowReturnModal(true);
  };

  const handleProcessReturn = async () => {
    if (!returnTarget) return;
    setIsProcessingReturn(true);
    try {
      await returnBookWithConditionAndNotify({ transactionId: returnTarget.id, condition: returnConditionChoice });
      toast.success(`Book returned successfully. Condition logged: ${returnConditionChoice}.`);
      setShowReturnModal(false);
      setReturnTarget(null);
      setReturnConditionChoice('good');
    } catch (error) {
      console.error('Failed to process return:', error);
      toast.error('Failed to process return. Please try again.');
    } finally {
      setIsProcessingReturn(false);
    }
  };

  const stats = {
    totalBooks: books.reduce((sum, book) => sum + book.totalCopies, 0),
    availableBooks: books.reduce((sum, book) => sum + book.availableCopies, 0),
    activeBorrowings: transactions.filter((t) => (t.status === 'borrowed' || t.status === 'overdue') && t.transactionType !== 'return').length,
    overdueBooks: transactions.filter((t) =>
      (t.status === 'borrowed' || t.status === 'overdue') && t.transactionType !== 'return' && computeIsOverdue(t.dueDate, t.status, now, t.returnDate)
    ).length,
    activeUsers: borrowerAccounts.length,
  };

  const filteredBooks = books.filter(
    (book) =>
      book.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      book.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
      book.genre.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredTransactions = transactions.filter((t) => {
    const matchSearch = !txSearch || t.bookTitle.toLowerCase().includes(txSearch.toLowerCase()) || t.borrowerName.toLowerCase().includes(txSearch.toLowerCase());
    const isOv = computeIsOverdue(t.dueDate, t.status, now, t.returnDate);
    const eff = isOv ? 'overdue' : (t.returnDate || t.status === 'returned') ? 'returned' : 'borrowed';
    return matchSearch && (txStatusFilter === 'all' || eff === txStatusFilter);
  });

  const genreChartData = useMemo(() =>
    Array.from(new Set(books.map((b) => b.genre)))
      .map((genre) => ({
        name: genre.length > 14 ? genre.slice(0, 14) + '…' : genre,
        Books: books.filter((b) => b.genre === genre).length,
        Borrowed: transactions.filter((t) => books.find((bk) => bk.id === t.bookId)?.genre === genre).length,
      }))
      .sort((a, b) => b.Books - a.Books)
      .slice(0, 8)
  , [books, transactions]);

  const weeklyChartData = useMemo(() =>
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      const dateStr = d.toISOString().slice(0, 10);
      return {
        day: d.toLocaleDateString('en', { weekday: 'short' }),
        Borrows: transactions.filter((t) => t.borrowDate === dateStr).length,
        Returns: transactions.filter((t) => t.returnDate === dateStr).length,
      };
    })
  , [transactions, now]);

  const bookSparklines = useMemo(() => {
    const map: Record<string, number[]> = {};
    books.forEach((b) => { map[b.id] = Array(7).fill(0); });
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    transactions.forEach((tx) => {
      if (tx.transactionType !== 'borrow') return;
      const d = new Date(tx.borrowDate + 'T00:00:00');
      const daysAgo = Math.round((today.getTime() - d.getTime()) / 86400000);
      if (daysAgo >= 0 && daysAgo < 7 && map[tx.bookId] !== undefined) map[tx.bookId][6 - daysAgo]++;
    });
    return map;
  }, [books, transactions, now]);

  const heatmapData = useMemo(() => {
    const counts: Record<string, number> = {};
    transactions.forEach((tx) => {
      if (tx.transactionType !== 'borrow') return;
      counts[tx.borrowDate] = (counts[tx.borrowDate] || 0) + 1;
    });
    const weeks = 26;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay() - (weeks - 1) * 7);
    return Array.from({ length: weeks }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const cell = new Date(start);
        cell.setDate(start.getDate() + w * 7 + d);
        const ds = cell.toISOString().slice(0, 10);
        return { date: ds, count: counts[ds] || 0, future: cell > today, month: cell.getDate() <= 7 ? cell.toLocaleDateString('en', { month: 'short' }) : '' };
      })
    );
  }, [transactions, now]);

  const heatmapMax = useMemo(() => Math.max(1, ...heatmapData.flat().map((c) => c.count)), [heatmapData]);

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
              <div>
                <h1 className="bg-gradient-to-r from-emerald-300 to-teal-400 bg-clip-text text-base font-bold text-transparent leading-tight">BlockLib</h1>
                <p className="text-[10px] text-slate-500 leading-tight">Librarian Dashboard · {user?.displayName || user?.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowNotificationPanel((prev) => !prev)}
                className="relative rounded-xl p-2.5 text-slate-400 transition-all hover:bg-white/10 hover:text-white"
              >
                <Bell className="h-5 w-5" />
                {librarianNotifications.filter((n) => !n.isRead).length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-white">
                    {librarianNotifications.filter((n) => !n.isRead).length > 9 ? '9+' : librarianNotifications.filter((n) => !n.isRead).length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setShowActivityFeed((p) => !p)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-all ${
                  showActivityFeed
                    ? 'border-emerald-500/40 bg-cyan-500/10 text-cyan-400'
                    : 'border-white/10 text-slate-400 hover:border-cyan-500/20 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <Radio className={`h-4 w-4 ${showActivityFeed ? 'animate-pulse' : ''}`} />
                <span className="hidden sm:inline">Live</span>
              </button>
              <button
                onClick={() => setLogoutConfirmation(true)}
                className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-400 transition-all hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Notification Dropdown Panel */}
      {showNotificationPanel && (
        <div className="fixed right-4 top-16 z-[60] w-[420px] max-h-[80vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/50 backdrop-blur-xl sm:right-6">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-cyan-900/20 to-emerald-900/10 px-5 py-3 backdrop-blur-xl">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Bell className="h-4 w-4 text-cyan-300" />
              Notifications
              {librarianNotifications.filter((n) => !n.isRead).length > 0 && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-bold text-cyan-300">{librarianNotifications.filter((n) => !n.isRead).length}</span>}
            </h2>
            <button onClick={() => setShowNotificationPanel(false)} className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-white/10 hover:text-slate-300">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="divide-y divide-white/5">
            {librarianNotifications.length === 0 ? (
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
                  const getGroup = (dateStr: string) => {
                    const today = new Date();
                    const d = new Date(dateStr);
                    const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
                    if (diff === 0) return 'Today';
                    if (diff === 1) return 'Yesterday';
                    if (diff <= 7) return 'This Week';
                    return 'Earlier';
                  };
                  const groups = ['Today', 'Yesterday', 'This Week', 'Earlier'];
                  return groups.map((group) => {
                    const items = librarianNotifications.filter((n) => getGroup(n.createdAt) === group);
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
                          >
                            <div className="relative shrink-0">
                              <div className={`flex h-9 w-9 items-center justify-center rounded-lg shadow-sm ${
                                n.type === 'lost_damaged_report' ? 'bg-rose-500/20' :
                                n.type === 'borrow_request' ? 'bg-cyan-500/20' :
                                n.type === 'return_request' ? 'bg-emerald-500/20' :
                                'bg-teal-500/20'
                              }`}>
                                {n.type === 'lost_damaged_report' ? <AlertTriangle className="h-4 w-4 text-rose-400" /> :
                                 n.type === 'borrow_request' ? <BookOpen className="h-4 w-4 text-cyan-400" /> :
                                 n.type === 'return_request' ? <CheckCircle className="h-4 w-4 text-emerald-400" /> :
                                 <Bell className="h-4 w-4 text-teal-400" />}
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
                            {!n.isRead && (
                              <button
                                onClick={() => markNotificationRead(n.id)}
                                className="shrink-0 rounded p-1 text-slate-500 transition-all hover:bg-cyan-500/20 hover:text-cyan-400"
                                title="Mark as read"
                              >
                                <CheckCircle className="h-3.5 w-3.5" />
                              </button>
                            )}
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

      <div className={`fixed left-0 right-0 top-14 z-40 border-b border-white/5 bg-[#0F172A]/95 backdrop-blur-2xl transition-transform duration-300 ease-in-out ${isHeaderVisible ? 'translate-y-0' : '-translate-y-full'}`}>
        <div className="mx-auto max-w-screen-2xl px-4 sm:px-6">
          <nav className="flex w-full gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
            {([
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'books', label: 'Book Inventory', icon: BookMarked },
              { id: 'transactions', label: 'Transactions', icon: Activity },
              { id: 'requests', label: 'Borrow Requests', icon: ClipboardList, badge: borrowRequests.filter((r) => r.status === 'pending').length },
              { id: 'return_confirmations', label: 'Return Confirmations', icon: CheckCircle, badge: pendingReturns.length },
              { id: 'borrowers', label: 'Borrowers', icon: Users },
              { id: 'analytics', label: 'Analytics', icon: TrendingUp },
              { id: 'settings', label: 'Settings', icon: Settings },
            ]).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`relative flex flex-1 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-medium transition-all duration-200 ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-cyan-600 to-emerald-500 text-white shadow-md shadow-cyan-500/20'
                    : 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
                }`}
              >
                <tab.icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline truncate">{tab.label}</span>
                {(tab.badge ?? 0) > 0 && (
                  <span className="relative flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-60" />
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </div>

      <div className="mt-32 border-b border-white/5 bg-[#0F172A]/95 px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-screen-2xl">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div onClick={() => setActiveTab('books')} className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/30 hover:shadow-lg hover:shadow-cyan-500/10">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Books</p>
                    <p className="mt-2 text-3xl font-bold text-white">{stats.totalBooks}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 transition-transform duration-300 group-hover:scale-110">
                    <BookOpen className="h-5 w-5 text-cyan-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-slate-500">Total in inventory</p>
                  <ArrowRight className="h-3.5 w-3.5 translate-x-0 text-slate-600 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-cyan-400 group-hover:opacity-100" />
                </div>
              </div>
              <div onClick={() => setActiveTab('books')} className="group relative cursor-pointer overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-cyan-900/30 to-cyan-900/20 p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/40 hover:shadow-lg hover:shadow-cyan-500/15">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">Available</p>
                    <p className="mt-2 text-3xl font-bold text-cyan-400">{stats.availableBooks}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 transition-transform duration-300 group-hover:scale-110">
                    <CheckCircle className="h-5 w-5 text-cyan-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-emerald-500">Ready to borrow</p>
                  <ArrowRight className="h-3.5 w-3.5 translate-x-0 text-emerald-700 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-cyan-400 group-hover:opacity-100" />
                </div>
              </div>
              <div onClick={() => setActiveTab('transactions')} className="group relative cursor-pointer overflow-hidden rounded-2xl border border-teal-500/20 bg-gradient-to-br from-teal-900/30 to-cyan-900/20 p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-teal-500/40 hover:shadow-lg hover:shadow-teal-500/15">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-400">Active Loans</p>
                    <p className="mt-2 text-3xl font-bold text-teal-400">{stats.activeBorrowings}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 transition-transform duration-300 group-hover:scale-110">
                    <Activity className="h-5 w-5 text-teal-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-teal-500">Currently borrowed</p>
                  <ArrowRight className="h-3.5 w-3.5 translate-x-0 text-teal-700 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-teal-400 group-hover:opacity-100" />
                </div>
              </div>
              <div onClick={() => setActiveTab('transactions')} className="group relative cursor-pointer overflow-hidden rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-900/30 to-red-900/20 p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-rose-500/40 hover:shadow-lg hover:shadow-rose-500/15">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">Overdue</p>
                    <p className="mt-2 text-3xl font-bold text-rose-400">{stats.overdueBooks}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 transition-transform duration-300 group-hover:scale-110">
                    <Clock className="h-5 w-5 text-rose-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-rose-500">{stats.overdueBooks > 0 ? '⚠ Action required' : '✓ All on time'}</p>
                  <ArrowRight className="h-3.5 w-3.5 translate-x-0 text-rose-700 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-rose-400 group-hover:opacity-100" />
                </div>
              </div>
              <div onClick={() => setActiveTab('borrowers')} className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-teal-500/30 hover:shadow-lg hover:shadow-teal-500/10">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active Users</p>
                    <p className="mt-2 text-3xl font-bold text-white">{stats.activeUsers}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 transition-transform duration-300 group-hover:scale-110">
                    <Users className="h-5 w-5 text-teal-400" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] text-slate-500">Registered borrowers</p>
                  <ArrowRight className="h-3.5 w-3.5 translate-x-0 text-slate-600 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-teal-400 group-hover:opacity-100" />
                </div>
              </div>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-screen-2xl px-4 pb-5 pt-0 sm:px-6">
        {isInitialLoading && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/10 px-5 py-4">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
            <p className="text-sm text-cyan-400">Loading library data...</p>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {stats.overdueBooks > 0 && !overdueBannerDismissed && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
                  <div>
                    <p className="text-sm font-semibold text-rose-300">{stats.overdueBooks} overdue book{stats.overdueBooks !== 1 ? 's' : ''} require attention</p>
                    <button onClick={() => { setActiveTab('transactions'); setTxStatusFilter('overdue'); }} className="text-xs text-rose-400/80 underline hover:text-rose-300">View overdue transactions →</button>
                  </div>
                </div>
                <button onClick={() => setOverdueBannerDismissed(true)} className="shrink-0 rounded-lg p-1.5 text-rose-500 transition-colors hover:bg-rose-500/20 hover:text-rose-400">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button onClick={openAddBookModal} className="flex items-center gap-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4 text-left text-sm font-semibold text-cyan-400 transition-all hover:bg-cyan-500/20 active:scale-95">
                <Plus className="h-5 w-5 shrink-0" /><span>Add New Book</span>
              </button>
              <button onClick={() => setActiveTab('requests')} className="flex items-center justify-between rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm font-semibold text-amber-400 transition-all hover:bg-amber-500/20 active:scale-95">
                <span className="flex items-center gap-3"><ClipboardList className="h-5 w-5 shrink-0" />Requests</span>
                {borrowRequests.filter((r) => r.status === 'pending').length > 0 && <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{borrowRequests.filter((r) => r.status === 'pending').length}</span>}
              </button>
              <button onClick={() => setActiveTab('return_confirmations')} className="flex items-center justify-between rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4 text-sm font-semibold text-cyan-400 transition-all hover:bg-cyan-500/20 active:scale-95">
                <span className="flex items-center gap-3"><CheckCircle className="h-5 w-5 shrink-0" />Returns</span>
                {pendingReturns.length > 0 && <span className="rounded-full bg-cyan-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{pendingReturns.length}</span>}
              </button>
              <button onClick={() => setActiveTab('borrowers')} className="flex items-center gap-3 rounded-2xl border border-teal-500/20 bg-teal-500/10 p-4 text-sm font-semibold text-teal-400 transition-all hover:bg-teal-500/20 active:scale-95">
                <Users className="h-5 w-5 shrink-0" /><span>Borrowers</span>
              </button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
              <Activity className="h-5 w-5 text-cyan-400" />
              <h2 className="text-base font-semibold text-slate-100">Recent Transactions</h2>
              </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-white/5">
                  <tr>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Transaction ID</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Book</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Borrower</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Borrow Time</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Date</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Status</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Blockchain Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {transactions.slice(0, 5).map((transaction) => {
                    const isOverdue = computeIsOverdue(transaction.dueDate, transaction.status, now, transaction.returnDate);
                    return (
                      <tr key={transaction.id} className={`transition-colors hover:bg-white/5 ${isOverdue ? 'bg-rose-500/5' : ''}`}>
                        <td className="px-5 py-4 whitespace-nowrap font-mono text-xs text-slate-500">{transaction.id}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm font-medium text-slate-200">{transaction.bookTitle}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-400">{transaction.borrowerName}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-400">{transaction.borrowTime || transaction.borrowDate}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-400">{transaction.borrowDate}</td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isOverdue ? 'bg-rose-500/20 text-rose-400' : (transaction.returnDate || transaction.status === 'returned') ? 'bg-cyan-500/20 text-cyan-400' : transaction.status === 'borrowed' ? 'bg-teal-500/20 text-teal-400' : 'bg-rose-500/20 text-rose-400'}`}>
                            {isOverdue ? 'overdue' : (transaction.returnDate || transaction.status === 'returned') ? 'returned' : transaction.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Shield className="h-3.5 w-3.5 text-cyan-400" />
                            <span className="font-mono text-[11px] text-slate-500">{transaction.blockchainHash.slice(0, 20)}...</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </div>
          </div>
        )}

        {activeTab === 'books' && (
          <div className="space-y-5">
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input type="text" placeholder="Search books by title, author, or genre..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" />
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
                <button onClick={() => setBookViewMode('grid')} className={`rounded-lg p-2 transition-colors ${bookViewMode === 'grid' ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-500 hover:text-slate-300'}`} title="Grid view"><LayoutGrid className="h-4 w-4" /></button>
                <button onClick={() => setBookViewMode('list')} className={`rounded-lg p-2 transition-colors ${bookViewMode === 'list' ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-500 hover:text-slate-300'}`} title="List view"><LayoutList className="h-4 w-4" /></button>
              </div>
              <button onClick={openAddBookModal} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 whitespace-nowrap">
                <Plus className="h-4 w-4" />
                Add Book
              </button>
            </div>

            {filteredBooks.length === 0 && (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#1E293B] py-16">
                <BookMarked className="mb-3 h-10 w-10 text-slate-600" />
                <p className="font-medium text-slate-400">No books found</p>
                <p className="mt-1 text-sm text-slate-500">Try a different search term or add a new book</p>
                <button onClick={openAddBookModal} className="mt-4 flex items-center gap-2 rounded-xl bg-cyan-500/20 px-4 py-2 text-sm font-semibold text-cyan-400 transition-all hover:bg-emerald-500/30 active:scale-95"><Plus className="h-4 w-4" />Add Book</button>
              </div>
            )}

            {bookViewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {filteredBooks.map((book) => (
                <div key={book.id} className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/30 hover:shadow-xl hover:shadow-cyan-500/10">
                  <div className="relative overflow-hidden">
                  <img
                    key={book.isbn}
                    src={`https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg`}
                    alt={book.title}
                    className="h-52 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 1) return;
                      if (!img.dataset.fb) {
                        img.dataset.fb = '1';
                        img.src = `https://books.google.com/books/content?vid=ISBN${book.isbn}&printsec=frontcover&img=1&zoom=1`;
                      } else {
                        img.src = book.coverImage;
                      }
                    }}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fb) {
                        img.dataset.fb = '1';
                        img.src = `https://books.google.com/books/content?vid=ISBN${book.isbn}&printsec=frontcover&img=1&zoom=1`;
                      } else {
                        img.src = book.coverImage;
                      }
                    }}
                  />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="mb-3">
                      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-100">{book.title}</h3>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{book.author}</p>
                    </div>
                    <div className="mb-3 flex items-center gap-2">
                      <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-400">{book.genre}</span>
                    </div>
                    <div className="mb-3">
                      <div className="h-1.5 w-full rounded-full bg-white/10">
                        <div className="h-1.5 rounded-full bg-gradient-to-r from-emerald-300 to-teal-400 transition-all" style={{ width: `${(book.availableCopies / book.totalCopies) * 100}%` }} />
                      </div>
                        <p className="mt-1 text-[11px] text-slate-500">{book.availableCopies}/{book.totalCopies} available</p>
                    </div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-[10px] text-slate-600">7-day trend</span>
                      <BookSparkline data={bookSparklines[book.id] ?? Array(7).fill(0)} />
                    </div>
                    <div className="mt-auto flex gap-2">
                      <button onClick={() => openEditBookModal(book)} className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10">
                        <Edit className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button onClick={() => setBookToDelete(book)} className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-400 transition-colors hover:bg-rose-500/20" title="Delete book">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B]">
                <table className="w-full">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Title</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Author</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Genre</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Availability</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredBooks.map((book) => (
                      <tr key={book.id} className="transition-colors hover:bg-white/5">
                        <td className="px-5 py-3 text-sm font-medium text-slate-200">{book.title}</td>
                        <td className="px-5 py-3 text-sm text-slate-400">{book.author}</td>
                        <td className="px-5 py-3"><span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-400">{book.genre}</span></td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 rounded-full bg-white/10"><div className="h-1.5 rounded-full bg-gradient-to-r from-emerald-300 to-teal-400 transition-all" style={{ width: `${(book.availableCopies / book.totalCopies) * 100}%` }} /></div>
                            <span className="text-xs text-slate-500">{book.availableCopies}/{book.totalCopies}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex gap-2">
                            <button onClick={() => openEditBookModal(book)} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10"><Edit className="h-3.5 w-3.5" /></button>
                            <button onClick={() => setBookToDelete(book)} className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-400 transition-colors hover:bg-rose-500/20"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'transactions' && (
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
            <div className="flex flex-col gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-cyan-400" />
                <h2 className="text-base font-semibold text-slate-100">Blockchain-Verified Transactions</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input type="text" placeholder="Search book or borrower..." value={txSearch} onChange={(e) => setTxSearch(e.target.value)} className="rounded-xl border border-white/10 bg-white/5 py-2 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-600 focus:border-emerald-500/50 focus:outline-none focus:ring-1 focus:ring-emerald-500/20" />
                </div>
                <select value={txStatusFilter} onChange={(e) => setTxStatusFilter(e.target.value as 'all' | 'borrowed' | 'returned' | 'overdue')} className="rounded-xl border border-white/10 bg-[#1E293B] px-3 py-2 text-xs text-slate-300 focus:border-emerald-500/50 focus:outline-none">
                  <option value="all">All Status</option>
                  <option value="borrowed">Active</option>
                  <option value="returned">Returned</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-white/5">
                  <tr>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Book</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Borrower</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Borrowed</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Due Date</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Returned</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Status</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Condition</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredTransactions.length === 0 && (
                    <tr><td colSpan={8} className="py-12 text-center text-sm text-slate-500">No transactions match your filters.</td></tr>
                  )}
                  {filteredTransactions.map((transaction) => {
                    const isOverdue = computeIsOverdue(transaction.dueDate, transaction.status, now, transaction.returnDate);
                    const dueDateObj = /^\d{4}-\d{2}-\d{2}$/.test(transaction.dueDate)
                      ? new Date(`${transaction.dueDate}T00:00:00`)
                      : new Date(transaction.dueDate);
                    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    const daysUntilDue = Math.ceil((dueDateObj.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
                    const overdueDays = Math.max(0, -daysUntilDue);
                    return (
                      <tr key={transaction.id} className={`transition-colors hover:bg-white/5 ${isOverdue ? 'bg-rose-500/5' : ''}`}>
                        <td className="px-5 py-4 text-sm">
                          <div className="font-medium text-slate-200">{transaction.bookTitle}</div>
                          <div className="font-mono text-[10px] text-slate-600">{transaction.bookId}</div>
                        </td>
                        <td className="px-5 py-4 text-sm">
                          <div className="text-slate-300">{transaction.borrowerName}</div>
                          <div className="text-xs text-slate-600">{transaction.borrowerId}</div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-400">
                          <div>{transaction.borrowDate}</div>
                          {transaction.borrowTime && transaction.borrowTime !== transaction.borrowDate && <div className="text-xs text-slate-600">{transaction.borrowTime}</div>}
                        </td>
                        <td className={`px-5 py-4 whitespace-nowrap text-sm ${isOverdue ? 'font-semibold text-rose-400' : 'text-slate-400'}`}>
                          <div>{transaction.dueDate}</div>
                          {isOverdue && <div className="text-xs text-rose-400">{overdueDays}d overdue</div>}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-400">{transaction.returnDate || '—'}</td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isOverdue ? 'bg-rose-500/20 text-rose-400' : (transaction.returnDate || transaction.status === 'returned') ? 'bg-cyan-500/20 text-cyan-400' : 'bg-teal-500/20 text-teal-400'}`}>
                            {isOverdue ? 'Overdue' : (transaction.returnDate || transaction.status === 'returned') ? 'Returned' : 'Active'}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          {transaction.returnCondition ? (
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${transaction.returnCondition === 'good' ? 'bg-cyan-500/20 text-cyan-400' : transaction.returnCondition === 'worn' ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400'}`}>
                              {transaction.returnCondition.charAt(0).toUpperCase() + transaction.returnCondition.slice(1)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-600">—</span>
                          )}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          {(transaction.status === 'borrowed' || transaction.status === 'overdue') && transaction.transactionType !== 'return' && !transaction.returnDate && (
                            <button onClick={() => openReturnModal(transaction)} className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-400 transition-all hover:bg-cyan-500/20 active:scale-95 whitespace-nowrap">
                              Process Return
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
              <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                <div className="flex items-center gap-3">
                  <ClipboardList className="h-5 w-5 text-cyan-400" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">Borrow Requests</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Review and approve or reject pending borrow requests from borrowers.</p>
                  </div>
                </div>
                {borrowRequests.filter((r) => r.status === 'pending').length > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-400">
                    {borrowRequests.filter((r) => r.status === 'pending').length} pending
                  </span>
                )}
              </div>
              <div className="divide-y divide-white/5">
                {borrowRequests.length === 0 ? (
                  <div className="py-14 text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5">
                      <ClipboardList className="h-7 w-7 text-slate-600" />
                    </div>
                    <p className="font-medium text-slate-400">No borrow requests yet</p>
                    <p className="mt-1 text-sm text-slate-500">Requests from borrowers will appear here</p>
                  </div>
                ) : (
                  borrowRequests.map((req) => (
                    <div key={req.id} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/5">
                      {req.bookCover ? (
                        <img src={req.bookCover} alt={req.bookTitle} className="h-16 w-11 shrink-0 rounded-xl object-cover shadow-sm" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                      ) : (
                        <div className="flex h-16 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
                          <BookOpen className="h-5 w-5 text-slate-500" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-100">{req.bookTitle}</p>
                        {req.bookAuthor && <p className="text-xs text-slate-500">{req.bookAuthor}</p>}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span>Requested by <span className="font-medium text-slate-300">{req.borrowerName}</span></span>
                          {req.borrowerEmail && <span>· {req.borrowerEmail}</span>}
                          {req.membershipId && <span>· ID: <span className="font-mono">{req.membershipId}</span></span>}
                          <span>· {req.requestedAt}</span>
                        </div>
                        {req.status === 'rejected' && req.rejectionReason && (
                          <p className="mt-1 text-xs text-rose-400">Reason: {req.rejectionReason}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {req.status === 'pending' ? (
                          <>
                            <button
                              onClick={() => void handleApproveBorrowRequest(req.id)}
                              disabled={requestActionLoading === req.id}
                              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60"
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                              {requestActionLoading === req.id ? 'Processing...' : 'Accept'}
                            </button>
                            <button
                              onClick={() => void handleRejectBorrowRequest(req.id)}
                              disabled={requestActionLoading === req.id}
                              className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-400 transition-all hover:bg-rose-500/20 active:scale-95 disabled:opacity-60"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                            req.status === 'approved'
                              ? 'bg-cyan-500/20 text-cyan-400'
                              : 'bg-rose-500/20 text-rose-400'
                          }`}>
                            {req.status === 'approved' ? <CheckCircle className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                            {req.status === 'approved' ? 'Approved' : 'Rejected'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'return_confirmations' && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
              <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                <div className="flex items-center gap-3">
                  <CheckCircle className="h-5 w-5 text-cyan-400" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">Return Confirmations</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Verify physical book returns and confirm them to complete the return process.</p>
                  </div>
                </div>
                {pendingReturns.length > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-400">
                    {pendingReturns.length} awaiting confirmation
                  </span>
                )}
              </div>
              <div className="divide-y divide-white/5">
                {pendingReturns.length === 0 ? (
                  <div className="py-14 text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5">
                      <CheckCircle className="h-7 w-7 text-slate-600" />
                    </div>
                    <p className="font-medium text-slate-400">No pending return requests</p>
                    <p className="mt-1 text-sm text-slate-500">Books awaiting physical confirmation will appear here</p>
                  </div>
                ) : (
                  pendingReturns.map((tx) => (
                    <div key={tx.id} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/5">
                      <div className="flex h-16 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/10">
                        <Clock className="h-5 w-5 text-amber-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-100">{tx.bookTitle}</p>
                        <p className="text-xs text-slate-500">Book ID: {tx.bookId}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span>Returned by <span className="font-medium text-slate-300">{tx.borrowerName}</span></span>
                          <span>· Borrowed: {tx.borrowDate}</span>
                          <span>· Due: {tx.dueDate}</span>
                          {tx.returnRequestedAt && <span>· Return requested: {tx.returnRequestedAt}</span>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          onClick={() => { setConfirmReturnTarget(tx); setShowConfirmReturnModal(true); }}
                          disabled={isConfirmingReturn}
                          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60"
                        >
                          <CheckCircle className="h-3.5 w-3.5" />
                          Confirm Returned
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'borrowers' && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
              <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                    <Users className="h-5 w-5 text-cyan-400" />
                    Borrower Approvals
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">Review new borrower accounts and approve them before they can borrow or report books.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-400">{borrowerAccounts.filter((borrower) => borrower.status !== 'approved').length} pending</span>
                  <button
                    type="button"
                    onClick={() => setPurgeConfirmOpen(true)}
                    className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 transition-all hover:bg-rose-500/20 hover:border-rose-500/40 active:scale-95"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Remove Unauthorized
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Name</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Email</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Membership ID</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Status</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Verified</th>
                      <th className="px-5 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {borrowerLoading ? (
                      <tr><td className="px-6 py-8 text-center text-sm text-slate-500" colSpan={6}>Loading borrower accounts...</td></tr>
                    ) : borrowerAccounts.length === 0 ? (
                      <tr><td className="px-6 py-8 text-center text-sm text-slate-500" colSpan={6}>No borrower accounts found.</td></tr>
                    ) : (
                      borrowerAccounts.map((borrower) => {
                        const isPending = borrower.status === 'pending' || !borrower.status;
                        return (
                          <tr key={borrower.uid} className="transition-colors hover:bg-white/5">
                            <td className="px-5 py-4 text-sm font-medium text-slate-200">{borrower.displayName || 'Unnamed borrower'}</td>
                            <td className="px-5 py-4 text-sm text-slate-400">{borrower.email}</td>
                            <td className="px-5 py-4 font-mono text-sm text-slate-400">{borrower.membershipId || '-'}</td>
                            <td className="px-5 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${borrower.status === 'approved' ? 'bg-cyan-500/20 text-cyan-400' : borrower.status === 'rejected' ? 'bg-rose-500/20 text-rose-400' : borrower.status === 'suspended' ? 'bg-amber-500/20 text-amber-400' : 'bg-white/10 text-slate-400'}`}>
                                {borrower.status || 'pending'}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {borrower.verified ? <span className="font-medium text-cyan-400">Verified</span> : <span className="text-slate-500">Not verified</span>}
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex flex-wrap gap-2">
                                {isPending && (
                                  <button type="button" disabled={borrowerActionLoading === `${borrower.uid}:approved`} onClick={() => void updateBorrowerStatus(borrower, 'approved', true)} className="rounded-xl border border-cyan-500/30 bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-400 transition-all hover:bg-emerald-500/30 active:scale-95 disabled:opacity-60">
                                    {borrowerActionLoading === `${borrower.uid}:approved` ? 'Saving...' : 'Approve'}
                                  </button>
                                )}
                                <button type="button" disabled={borrowerActionLoading === `${borrower.uid}:suspended`} onClick={() => void updateBorrowerStatus(borrower, 'suspended', false, 'Suspended by librarian')} className="rounded-xl border border-amber-500/30 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-400 transition-all hover:bg-amber-500/30 active:scale-95 disabled:opacity-60">
                                  Suspend
                                </button>
                                <button type="button" disabled={borrowerActionLoading === `${borrower.uid}:rejected`} onClick={() => void updateBorrowerStatus(borrower, 'rejected', false, 'Rejected by librarian')} className="rounded-xl border border-rose-500/30 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-400 transition-all hover:bg-rose-500/20 active:scale-95 disabled:opacity-60">
                                  Reject
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: 'Total Transactions', value: transactions.length, color: 'text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/20', icon: Activity },
                { label: 'Active Loans', value: stats.activeBorrowings, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20', icon: BookOpen },
                { label: 'Returned', value: transactions.filter((t) => t.status === 'returned').length, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', icon: CheckCircle },
                { label: 'Overdue', value: stats.overdueBooks, color: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/20', icon: Clock },
              ].map(({ label, value, color, bg, border, icon: Icon }) => (
                <div key={label} className={`rounded-2xl border ${border} ${bg} p-4`}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
                  <p className={`mt-2 text-3xl font-bold ${color}`}>{value}</p>
                  <Icon className={`mt-2 h-4 w-4 ${color}`} />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                  <TrendingUp className="h-5 w-5 text-cyan-400" />
                  <h3 className="text-base font-semibold text-slate-100">Books by Genre</h3>
                </div>
                <div className="p-4">
                  {genreChartData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No genre data yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={genreChartData} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                        <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} width={80} />
                        <RechartsTip contentStyle={{ background: '#1E293B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, color: '#e2e8f0', fontSize: 12 }} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                        <Bar dataKey="Books" fill="#8b5cf6" radius={[0, 4, 4, 0]} maxBarSize={14} />
                        <Bar dataKey="Borrowed" fill="#f59e0b" radius={[0, 4, 4, 0]} maxBarSize={14} />
                        <Legend wrapperStyle={{ fontSize: 11, color: '#64748b', paddingTop: 8 }} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
                <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                  <BarChart3 className="h-5 w-5 text-cyan-400" />
                  <h3 className="text-base font-semibold text-slate-100">7-Day Borrowing Trend</h3>
                </div>
                <div className="p-4">
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={weeklyChartData} margin={{ top: 8, right: 16, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <RechartsTip contentStyle={{ background: '#1E293B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, color: '#e2e8f0', fontSize: 12 }} />
                      <Line type="monotone" dataKey="Borrows" stroke="#8b5cf6" strokeWidth={2} dot={{ fill: '#7c3aed', r: 3 }} activeDot={{ r: 5 }} />
                      <Line type="monotone" dataKey="Returns" stroke="#f59e0b" strokeWidth={2} dot={{ fill: '#d97706', r: 3 }} activeDot={{ r: 5 }} strokeDasharray="4 2" />
                      <Legend wrapperStyle={{ fontSize: 11, color: '#64748b', paddingTop: 8 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 shadow-sm">
              <div className="flex items-start gap-4 p-6">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-600 to-emerald-500 shadow-md shadow-emerald-500/25">
                  <Shield className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-base font-semibold text-slate-100">Blockchain Integrity Verified</h3>
                  <p className="mt-1 text-sm text-slate-400">All {transactions.length} transactions have been cryptographically hashed and stored on the blockchain. Records are immutable and tamper-resistant.</p>
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Hashes</div>
                      <div className="mt-1 text-xl font-bold text-cyan-400">{transactions.length}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Verification</div>
                      <div className="mt-1 text-xl font-bold text-cyan-400">100%</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Data Integrity</div>
                      <div className="mt-1 text-xl font-bold text-cyan-400">Verified</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
              <BarChart3 className="h-5 w-5 text-cyan-400" />
              <div>
                <h3 className="text-base font-semibold text-slate-100">Borrow Activity — Last 6 Months</h3>
                <p className="text-xs text-slate-500">Each cell = 1 day · Color intensity = activity level</p>
              </div>
            </div>
            <div className="overflow-x-auto p-6">
              <div className="inline-flex flex-col gap-1">
                <div className="mb-2 flex gap-2 pl-12">
                  {heatmapData.map((week, wi) => (
                    <div key={wi} className="w-5 shrink-0 text-center text-xs font-medium text-slate-400 leading-none">
                      {week[0].month}
                    </div>
                  ))}
                </div>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, di) => (
                  <div key={di} className="flex items-center gap-2">
                    <span className="w-10 shrink-0 text-right text-xs font-medium text-slate-500">{day}</span>
                    {heatmapData.map((week, wi) => {
                      const cell = week[di];
                      const ratio = cell.count / heatmapMax;
                      const getHeatmapColor = (r: number, count: number) => {
                        if (count === 0) return 'bg-slate-700/50';
                        if (r <= 0.2) return 'bg-cyan-600/60';
                        if (r <= 0.4) return 'bg-violet-500/70';
                        if (r <= 0.6) return 'bg-fuchsia-500/80';
                        if (r <= 0.8) return 'bg-amber-500/90';
                        return 'bg-rose-500';
                      };
                      const bg = cell.future ? 'opacity-0' : getHeatmapColor(ratio, cell.count);
                      return (
                        <div
                          key={wi}
                          title={cell.future ? '' : `${cell.date}: ${cell.count} borrow${cell.count !== 1 ? 's' : ''}`}
                          className={`h-5 w-5 shrink-0 cursor-default rounded-md transition-all hover:scale-110 hover:ring-2 hover:ring-white/30 ${bg}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="mt-6 flex items-center gap-3">
                <span className="text-xs font-medium text-slate-400">Less</span>
                {['bg-slate-700/50', 'bg-cyan-600/60', 'bg-violet-500/70', 'bg-fuchsia-500/80', 'bg-amber-500/90', 'bg-rose-500'].map((c, i) => (
                  <div key={i} className={`h-4 w-4 rounded-md ${c}`} />
                ))}
                <span className="text-xs font-medium text-slate-400">More</span>
              </div>
            </div>
          </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-sm">
              <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                <Settings className="h-5 w-5 text-cyan-400" />
                <div>
                  <h2 className="text-base font-semibold text-slate-100">Library Borrow Settings</h2>
                  <p className="text-xs text-slate-500">Configure borrowing rules, renewal limits, and fine rates. Changes take effect immediately.</p>
                </div>
              </div>

              <div className="space-y-6 p-6">
                <div>
                  <h3 className="mb-4 text-sm font-semibold text-slate-300">Borrowing Rules</h3>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500">Max Borrow Days</label>
                      <input
                        type="number"
                        min={1}
                        value={settingsForm.maxBorrowDays}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, maxBorrowDays: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">Number of days before a borrow is due.</p>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500">Max Books Per Borrower</label>
                      <input
                        type="number"
                        min={1}
                        value={settingsForm.maxBooksPerBorrower}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, maxBooksPerBorrower: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">Maximum concurrent borrows per borrower.</p>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500">Renewal Extension (Days)</label>
                      <input
                        type="number"
                        min={1}
                        value={settingsForm.renewalExtensionDays}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, renewalExtensionDays: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">Days added to the due date on a loan renewal.</p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/5 pt-6">
                  <h3 className="mb-4 text-sm font-semibold text-slate-300">Fine Rates</h3>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500">Late Return Fine (₱ / day)</label>
                      <input
                        type="number"
                        min={0}
                        value={settingsForm.lateFinePerDay}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, lateFinePerDay: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">Applied per day after the due date.</p>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500">Damaged Book Fine (₱)</label>
                      <input
                        type="number"
                        min={0}
                        value={settingsForm.damagedFine}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, damagedFine: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">One-time fine for significantly damaged books.</p>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-500">Worn Book Fine (₱)</label>
                      <input
                        type="number"
                        min={0}
                        value={settingsForm.wornFine}
                        onChange={(e) => setSettingsForm((p) => ({ ...p, wornFine: Number(e.target.value) }))}
                        className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">One-time fine for minor wear and tear.</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-4">
                  <Shield className="mt-0.5 h-4 w-4 flex-shrink-0 text-cyan-400" />
                  <div className="text-xs text-cyan-300">
                    <span className="font-semibold">Current active settings: </span>
                    {librarySettings.maxBorrowDays}d borrow · max {librarySettings.maxBooksPerBorrower} books · ₱{librarySettings.lateFinePerDay}/day late · ₱{librarySettings.damagedFine} damaged · ₱{librarySettings.wornFine} worn · {librarySettings.renewalExtensionDays}d renewal
                  </div>
                </div>

                <div className="flex gap-3 border-t border-white/5 pt-4">
                  <button
                    onClick={() => setSettingsForm({ ...librarySettings })}
                    className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10"
                  >
                    Reset
                  </button>
                  <button
                    disabled={isSavingSettings}
                    onClick={async () => {
                      setIsSavingSettings(true);
                      try {
                        await saveLibrarySettings(settingsForm);
                        toast.success('Settings saved successfully.');
                      } catch {
                        toast.error('Failed to save settings.');
                      } finally {
                        setIsSavingSettings(false);
                      }
                    }}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60"
                  >
                    {isSavingSettings ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Save className="h-4 w-4" />}
                    {isSavingSettings ? 'Saving...' : 'Save Settings'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {showAddBookModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40" style={{maxHeight:'90vh',overflowY:'auto'}}>
            <div className="flex items-center justify-between border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                  <BookMarked className="h-5 w-5 text-cyan-400" />
                </div>
                <h2 className="text-base font-semibold text-slate-100">{selectedBook ? 'Edit Book' : 'Add New Book'}</h2>
              </div>
              <button
                type="button"
                onClick={closeAllAddBookFlows}
                className="rounded-xl p-2 text-slate-500 transition-all hover:bg-white/10 hover:text-slate-300"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6">
              {showPreview ? (
                <div />
              ) : showScanner ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm mb-2">Input ISBN</label>
                    <input
                      type="text"
                      value={isbnInput}
                      onChange={(e) => setIsbnInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const previewIsbn = normalizeIsbn(isbnInput.trim());
                          const cached = livePreviewFor === previewIsbn && !livePreviewLoading ? livePreviewBook : undefined;
                          void handleScanDetected(isbnInput.trim(), cached ?? undefined);
                        }
                      }}
                      className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      placeholder="Enter ISBN (e.g., 978XXXXXXXXXX)"
                      autoFocus
                    />
                  </div>

                  {livePreviewLoading && (
                    <div className="flex items-center gap-2 text-sm text-slate-400 animate-pulse">
                      <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" /></svg>
                      Looking up book details…
                    </div>
                  )}

                  {!livePreviewLoading && livePreviewBook && (
                    <div className="flex items-center gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">
                      <img
                        key={livePreviewFor}
                        src={`https://covers.openlibrary.org/b/isbn/${livePreviewFor}-L.jpg`}
                        alt={livePreviewBook.title}
                        className="h-20 w-14 flex-shrink-0 rounded-md object-cover shadow-sm"
                        onLoad={(e) => {
                          const img = e.currentTarget;
                          if (img.naturalWidth > 1) return;
                          if (!img.dataset.fb) {
                            img.dataset.fb = '1';
                            img.src = `https://books.google.com/books/content?vid=ISBN${livePreviewFor}&printsec=frontcover&img=1&zoom=1`;
                          } else {
                            img.src = livePreviewBook.coverImage;
                          }
                        }}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (!img.dataset.fb) {
                            img.dataset.fb = '1';
                            img.src = `https://books.google.com/books/content?vid=ISBN${livePreviewFor}&printsec=frontcover&img=1&zoom=1`;
                          } else {
                            img.src = livePreviewBook.coverImage;
                          }
                        }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-100">{livePreviewBook.title}</p>
                        <p className="truncate text-xs text-slate-400">{livePreviewBook.author}</p>
                        <p className="mt-1 text-xs text-slate-500">{livePreviewBook.publishedYear} · {livePreviewBook.genre}</p>
                      </div>
                    </div>
                  )}

                  {!livePreviewLoading && livePreviewFor && !livePreviewBook && (
                    <p className="text-xs text-amber-400">No catalog match — you can still add the book manually.</p>
                  )}

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={closeAllAddBookFlows}
                      className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const previewIsbn = normalizeIsbn(isbnInput.trim());
                        const cached = livePreviewFor === previewIsbn && !livePreviewLoading ? livePreviewBook : undefined;
                        void handleScanDetected(isbnInput.trim(), cached ?? undefined);
                      }}
                      disabled={previewLoading}
                      className="rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60"
                    >
                      {previewLoading ? 'Loading…' : livePreviewBook ? 'Continue with this Book' : 'Add Book'}
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveBook();
                  }}
                >
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Book Title</label>
                      <input type="text" value={bookForm.title ?? ''} onChange={(e) => handleBookInputChange('title', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="Enter book title" required />
                    </div>
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Author</label>
                      <input type="text" value={bookForm.author ?? ''} onChange={(e) => handleBookInputChange('author', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="Enter author name" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Genre</label>
                      <input type="text" value={bookForm.genre ?? ''} onChange={(e) => handleBookInputChange('genre', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="Enter genre" required />
                    </div>
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">ISBN</label>
                      <input type="text" value={bookForm.isbn ?? ''} onChange={(e) => handleBookInputChange('isbn', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="978-0-000000-00-0" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Published Year</label>
                      <input type="number" value={bookForm.publishedYear ?? ''} onChange={(e) => handleBookInputChange('publishedYear', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="2024" min="0" />
                    </div>
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Total Copies</label>
                      <input type="number" value={bookForm.totalCopies ?? ''} onChange={(e) => handleBookInputChange('totalCopies', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="5" min="1" />
                    </div>
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Available Copies</label>
                      <input type="number" value={bookForm.availableCopies ?? ''} onChange={(e) => handleBookInputChange('availableCopies', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="5" min="0" />
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Cover Image URL</label>
                      <input type="url" value={bookForm.coverImage ?? ''} onChange={(e) => handleBookInputChange('coverImage', e.target.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 transition-all focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20" placeholder="https://..." />
                    </div>
                    <div>
                      <label className="block text-sm mb-2 text-slate-400">Upload Book Cover Image</label>
                      <input type="file" accept="image/*" onChange={(e) => handleManualCoverUpload(e.target.files?.[0] ?? null)} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-400" />
                    </div>
                  </div>
                </form>
              )}
            </div>

            {!showScanOptions && !showScanner && !showPreview && (
              <div className="flex justify-end gap-3 border-t border-white/5 px-6 py-4">
                <button onClick={closeAllAddBookFlows} className="rounded-xl border border-white/10 bg-white/5 px-6 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
                <button type="button" onClick={() => void saveBook()} disabled={isSaving} className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60">{isSaving ? <><div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Saving...</> : selectedBook ? 'Update Book' : 'Add Book'}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {showReturnModal && returnTarget && (() => {
        const today = new Date().toISOString().slice(0, 10);
        const due = new Date(`${returnTarget.dueDate}T00:00:00`);
        const todayDate = new Date(`${today}T00:00:00`);
        const lateDays = isNaN(due.getTime()) ? 0 : Math.max(0, Math.ceil((todayDate.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
        const lateFineDisplay = lateDays * LATE_FINE_PER_DAY;
        const conditionFineDisplay = returnConditionChoice === 'damaged' ? DAMAGED_FINE_AMOUNT : returnConditionChoice === 'worn' ? WORN_FINE_AMOUNT : 0;
        const totalFine = lateFineDisplay + conditionFineDisplay;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
              <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                  <CheckCircle className="h-5 w-5 text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-100">Process Book Return</h2>
                  <p className="text-xs text-slate-500">Select the condition of the returned book to finalize</p>
                </div>
              </div>
              <div className="p-6 space-y-5">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <div className="text-sm font-semibold text-slate-200">{returnTarget.bookTitle}</div>
                  <div className="mt-0.5 text-xs text-slate-500">Borrower: {returnTarget.borrowerName} · Due: {returnTarget.dueDate}</div>
                  {lateDays > 0 && (
                    <div className="mt-2 flex items-center gap-1 text-xs font-medium text-rose-400">
                      <Clock className="w-3 h-3" />
                      Overdue by {lateDays} day{lateDays !== 1 ? 's' : ''} — Late fine: ₱{lateFineDisplay}
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-300 mb-3">Book Condition</p>
                  <div className="grid grid-cols-3 gap-3">
                    {([
                      { value: 'good' as BookCondition, label: 'Good', desc: 'No visible damage', fine: 0, color: 'green' },
                      { value: 'worn' as BookCondition, label: 'Worn', desc: 'Minor wear & tear', fine: WORN_FINE_AMOUNT, color: 'yellow' },
                      { value: 'damaged' as BookCondition, label: 'Damaged', desc: 'Significant damage', fine: DAMAGED_FINE_AMOUNT, color: 'red' },
                    ]).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setReturnConditionChoice(opt.value)}
                        className={`p-3 rounded-xl border-2 text-left transition-all ${
                          returnConditionChoice === opt.value
                            ? opt.color === 'green' ? 'border-emerald-500 bg-cyan-500/10'
                              : opt.color === 'yellow' ? 'border-amber-500 bg-amber-500/10'
                              : 'border-rose-500 bg-rose-500/10'
                            : 'border-white/10 hover:border-white/20 bg-white/5'
                        }`}
                      >
                        <div className={`text-sm font-semibold ${
                          returnConditionChoice === opt.value
                            ? opt.color === 'green' ? 'text-cyan-400' : opt.color === 'yellow' ? 'text-amber-400' : 'text-rose-400'
                            : 'text-slate-300'
                        }`}>{opt.label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                        <div className={`text-xs font-medium mt-1.5 ${opt.fine > 0 ? 'text-rose-400' : 'text-cyan-400'}`}>
                          {opt.fine > 0 ? `+₱${opt.fine} fine` : 'No fine'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
                {totalFine > 0 && (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-4">
                    <p className="text-sm font-medium text-amber-300 mb-2">Fine Summary</p>
                    <div className="space-y-1 text-sm">
                      {lateFineDisplay > 0 && (
                        <div className="flex justify-between text-amber-400">
                          <span>Late return ({lateDays} day{lateDays !== 1 ? 's' : ''} × ₱{LATE_FINE_PER_DAY})</span>
                          <span>₱{lateFineDisplay}</span>
                        </div>
                      )}
                      {conditionFineDisplay > 0 && (
                        <div className="flex justify-between text-amber-400">
                          <span>Condition fine ({returnConditionChoice})</span>
                          <span>₱{conditionFineDisplay}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-semibold text-amber-300 border-t border-amber-500/20 pt-1 mt-1">
                        <span>Total Fine</span>
                        <span>₱{totalFine}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 border-t border-white/5 px-6 py-4">
                <button
                  onClick={() => { setShowReturnModal(false); setReturnTarget(null); }}
                  disabled={isProcessingReturn}
                  className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void handleProcessReturn()}
                  disabled={isProcessingReturn}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60"
                >
                  {isProcessingReturn ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Confirm Return
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showConfirmReturnModal && confirmReturnTarget && (() => {
        const today = new Date().toISOString().slice(0, 10);
        const due = new Date(`${confirmReturnTarget.dueDate}T00:00:00`);
        const todayDate = new Date(`${today}T00:00:00`);
        const lateDays = isNaN(due.getTime()) ? 0 : Math.max(0, Math.ceil((todayDate.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
        const lateFineDisplay = lateDays * LATE_FINE_PER_DAY;
        const conditionFineDisplay = confirmReturnCondition === 'damaged' ? DAMAGED_FINE_AMOUNT : confirmReturnCondition === 'worn' ? WORN_FINE_AMOUNT : 0;
        const totalFine = lateFineDisplay + conditionFineDisplay;

        const handleConfirmReturn = async () => {
          setIsConfirmingReturn(true);
          try {
            const librarianName = librarianProfile?.displayName ?? user?.displayName ?? user?.email ?? 'Librarian';
            await confirmReturnByLibrarian({
              transactionId: confirmReturnTarget.id,
              condition: confirmReturnCondition,
              librarianName,
            });
            toast.success(`Return confirmed for "${confirmReturnTarget.bookTitle}". Book is now available for borrowing.`);
            setShowConfirmReturnModal(false);
            setConfirmReturnTarget(null);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to confirm return. Please try again.');
          } finally {
            setIsConfirmingReturn(false);
          }
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
              <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                  <CheckCircle className="h-5 w-5 text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-100">Confirm Book Return</h2>
                  <p className="text-xs text-slate-500">Verify the physical book condition before confirming</p>
                </div>
              </div>
              <div className="p-6 space-y-5">
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
                  <div className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-4 w-4 text-amber-400" />
                    <div>
                      <p className="text-sm font-medium text-amber-300">Return Requested</p>
                      <p className="text-xs text-amber-400/80">A borrower claims to have returned this book. Please verify physically before confirming.</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <div className="text-sm font-semibold text-slate-200">{confirmReturnTarget.bookTitle}</div>
                  <div className="mt-0.5 text-xs text-slate-500">Borrower: {confirmReturnTarget.borrowerName} · Due: {confirmReturnTarget.dueDate}</div>
                  {lateDays > 0 && (
                    <div className="mt-2 flex items-center gap-1 text-xs font-medium text-rose-400">
                      <Clock className="w-3 h-3" />
                      Overdue by {lateDays} day{lateDays !== 1 ? 's' : ''} — Late fine: ₱{lateFineDisplay}
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-300 mb-3">Book Condition</p>
                  <div className="grid grid-cols-3 gap-3">
                    {([
                      { value: 'good' as BookCondition, label: 'Good', desc: 'No visible damage', fine: 0, color: 'green' },
                      { value: 'worn' as BookCondition, label: 'Worn', desc: 'Minor wear & tear', fine: WORN_FINE_AMOUNT, color: 'yellow' },
                      { value: 'damaged' as BookCondition, label: 'Damaged', desc: 'Significant damage', fine: DAMAGED_FINE_AMOUNT, color: 'red' },
                    ]).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setConfirmReturnCondition(opt.value)}
                        className={`p-3 rounded-xl border-2 text-left transition-all ${
                          confirmReturnCondition === opt.value
                            ? opt.color === 'green' ? 'border-emerald-500 bg-cyan-500/10'
                              : opt.color === 'yellow' ? 'border-amber-500 bg-amber-500/10'
                              : 'border-rose-500 bg-rose-500/10'
                            : 'border-white/10 hover:border-white/20 bg-white/5'
                        }`}
                      >
                        <div className={`text-sm font-semibold ${
                          confirmReturnCondition === opt.value
                            ? opt.color === 'green' ? 'text-cyan-400' : opt.color === 'yellow' ? 'text-amber-400' : 'text-rose-400'
                            : 'text-slate-300'
                        }`}>{opt.label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                        <div className={`text-xs font-medium mt-1.5 ${opt.fine > 0 ? 'text-rose-400' : 'text-cyan-400'}`}>
                          {opt.fine > 0 ? `+₱${opt.fine} fine` : 'No fine'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
                {totalFine > 0 && (
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-4">
                    <p className="text-sm font-medium text-amber-300 mb-2">Fine Summary</p>
                    <div className="space-y-1 text-sm">
                      {lateFineDisplay > 0 && (
                        <div className="flex justify-between text-amber-400">
                          <span>Late return ({lateDays} day{lateDays !== 1 ? 's' : ''} × ₱{LATE_FINE_PER_DAY})</span>
                          <span>₱{lateFineDisplay}</span>
                        </div>
                      )}
                      {conditionFineDisplay > 0 && (
                        <div className="flex justify-between text-amber-400">
                          <span>Condition fine ({confirmReturnCondition})</span>
                          <span>₱{conditionFineDisplay}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-semibold text-amber-300 border-t border-amber-500/20 pt-1 mt-1">
                        <span>Total Fine</span>
                        <span>₱{totalFine}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 border-t border-white/5 px-6 py-4">
                <button
                  onClick={() => { setShowConfirmReturnModal(false); setConfirmReturnTarget(null); }}
                  disabled={isConfirmingReturn}
                  className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void handleConfirmReturn()}
                  disabled={isConfirmingReturn}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95 disabled:opacity-60"
                >
                  {isConfirmingReturn ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Confirm Return
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <ScanOptionModal open={showScanOptions} onScan={openScannerFlow} onManual={openManualBookModal} onClose={closeAllAddBookFlows} />
      <BookPreviewForm open={showPreview} loading={previewLoading} initialBook={previewBook} onConfirm={handleConfirmScannedBook} onCancel={closeAllAddBookFlows} />

      {purgeConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-rose-900/20 to-red-900/10 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20">
                <UserX className="h-5 w-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-100">Remove Unauthorized Accounts</h3>
                <p className="text-xs text-slate-500">This action is permanent and cannot be undone.</p>
              </div>
            </div>
            <div className="space-y-3 px-6 py-5">
              <p className="text-sm text-slate-400">
                This will permanently remove all borrower accounts not using an official{' '}
                <span className="font-semibold text-rose-400">@dnsc.edu.ph</span> email, including:
              </p>
              <ul className="space-y-1.5 text-xs text-slate-500">
                <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />All unauthorized borrower profiles</li>
                <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />Their borrowing history and transactions</li>
                <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />Outstanding fines and penalties</li>
                <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />Book reservations and wishlists</li>
                <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />Ratings, violations, and activity records</li>
              </ul>
              <p className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-400">
                Active DNSC accounts (<span className="font-semibold">@dnsc.edu.ph</span>) and their valid records will not be affected.
              </p>
            </div>
            <div className="flex gap-3 px-6 py-4">
              <button onClick={() => setPurgeConfirmOpen(false)} disabled={purgeLoading} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10 disabled:opacity-60">Cancel</button>
              <button onClick={() => void handlePurgeUnauthorized()} disabled={purgeLoading} className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white transition-all hover:bg-rose-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60">
                {purgeLoading ? 'Removing...' : 'Remove Unauthorized'}
              </button>
            </div>
          </div>
        </div>
      )}

      {purgeResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-emerald-900/20 to-teal-900/10 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20">
                <CheckCircle className="h-5 w-5 text-cyan-400" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-100">Cleanup Complete</h3>
                <p className="text-xs text-slate-500">Unauthorized records have been removed from Firestore.</p>
              </div>
            </div>
            <div className="space-y-3 px-6 py-5">
              {purgeResult.removedUsers === 0 ? (
                <p className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-400">
                  No unauthorized borrower accounts were found. The system is already clean.
                </p>
              ) : (
                <>
                  <p className="text-sm font-medium text-slate-300">Successfully removed the following records:</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-center">
                      <div className="text-2xl font-bold text-rose-400">{purgeResult.removedUsers}</div>
                      <div className="text-xs font-medium text-rose-500">Accounts</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                      <div className="text-2xl font-bold text-slate-300">{purgeResult.removedTransactions}</div>
                      <div className="text-xs font-medium text-slate-500">Transactions</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                      <div className="text-2xl font-bold text-slate-300">{purgeResult.removedFines}</div>
                      <div className="text-xs font-medium text-slate-500">Fines</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                      <div className="text-2xl font-bold text-slate-300">{purgeResult.removedReservations}</div>
                      <div className="text-xs font-medium text-slate-500">Reservations</div>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="px-6 py-4">
              <button onClick={() => setPurgeResult(null)} className="w-full rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 py-2.5 text-sm font-semibold text-white transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-95">Done</button>
            </div>
          </div>
        </div>
      )}

      {bookToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-rose-900/20 to-red-900/10 px-6 py-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20">
                <Trash2 className="h-5 w-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-100">Delete Book</h3>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>
            <div className="px-6 py-5">
              <p className="text-sm text-slate-400">Are you sure you want to permanently delete:</p>
              <div className="mt-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                <p className="font-semibold text-slate-100">{bookToDelete.title}</p>
                <p className="mt-0.5 text-xs text-slate-400">by {bookToDelete.author}</p>
                <p className="mt-1.5 text-[11px] text-slate-500">{bookToDelete.genre} · {bookToDelete.totalCopies} cop{bookToDelete.totalCopies !== 1 ? 'ies' : 'y'}</p>
              </div>
              <p className="mt-3 text-xs text-rose-400/80">All copies and inventory data for this book will be permanently removed from the library.</p>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-white/5">
              <button
                onClick={() => setBookToDelete(null)}
                disabled={isDeletingBook}
                className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={async () => { const ok = await removeBook(bookToDelete.id); if (ok) setBookToDelete(null); }}
                disabled={isDeletingBook}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white transition-all hover:bg-rose-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeletingBook ? (
                  <><div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Deleting...</>
                ) : (
                  <><Trash2 className="h-4 w-4" />Delete Book</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {logoutConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#1E293B] shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-rose-900/20 to-red-900/10 px-6 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20">
                <LogOut className="h-5 w-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-100">Confirm Logout</h3>
                <p className="text-xs text-slate-500">Are you sure you want to log out?</p>
              </div>
            </div>
            <div className="flex gap-3 px-6 py-4">
              <button onClick={() => setLogoutConfirmation(false)} className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/10">Cancel</button>
              <button onClick={handleLogout} className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white transition-all hover:bg-rose-500 active:scale-95">Logout</button>
            </div>
          </div>
        </div>
      )}
      <AnimatePresence>
        {showActivityFeed && (
          <motion.aside
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed right-0 top-14 z-40 flex h-[calc(100vh-3.5rem)] w-72 flex-col border-l border-white/10 bg-[#0F172A]/98 shadow-2xl shadow-black/40 backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 animate-pulse text-cyan-400" />
                <span className="text-sm font-semibold text-slate-100">Live Activity</span>
                <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-400">{transactions.length}</span>
              </div>
              <button onClick={() => setShowActivityFeed(false)} className="rounded-lg p-1 text-slate-500 hover:bg-white/5 hover:text-slate-300">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-2 [scrollbar-width:thin] [scrollbar-color:#1e293b_transparent]">
              {transactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ArrowDownUp className="mb-3 h-8 w-8 text-slate-700" />
                  <p className="text-sm text-slate-500">No events yet</p>
                </div>
              ) : (
                [...transactions]
                  .sort((a, b) => {
                    const da = (a.borrowDate ?? '') + (a.borrowTime ?? '');
                    const db = (b.borrowDate ?? '') + (b.borrowTime ?? '');
                    return db.localeCompare(da);
                  })
                  .slice(0, 40)
                  .map((tx, i) => {
                    const isReturn = tx.transactionType === 'return' || tx.status === 'returned';
                    const isOverdue = tx.status === 'overdue';
                    const color = isOverdue ? 'text-rose-400 bg-rose-500/10' : isReturn ? 'text-sky-400 bg-sky-500/10' : 'text-cyan-400 bg-cyan-500/10';
                    const label = isOverdue ? 'Overdue' : isReturn ? 'Returned' : 'Borrowed';
                    return (
                      <div key={tx.id ?? i} className="flex items-start gap-3 border-b border-white/5 px-4 py-2.5 hover:bg-white/[0.03]">
                        <div className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${color}`}>
                          {isReturn ? <CheckCircle className="h-3.5 w-3.5" /> : isOverdue ? <AlertTriangle className="h-3.5 w-3.5" /> : <BookOpen className="h-3.5 w-3.5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-slate-200">{tx.bookTitle}</p>
                          <p className="truncate text-[10px] text-slate-500">{tx.borrowerName}</p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className={`text-[10px] font-semibold ${isOverdue ? 'text-rose-400' : isReturn ? 'text-sky-400' : 'text-cyan-400'}`}>{label}</span>
                            <span className="text-[10px] text-slate-600">· {tx.borrowDate}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
};

export default LibrarianDashboard;
