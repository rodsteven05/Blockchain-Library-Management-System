import { addDoc, collection, deleteDoc, doc, getDocs, getDoc, query, runTransaction, setDoc, updateDoc, where, serverTimestamp, Timestamp, DocumentData, QueryDocumentSnapshot, onSnapshot, orderBy, arrayUnion, type Unsubscribe } from 'firebase/firestore';
import { db } from './firebase';
import { Book, Transaction, generateBlockchainHash, mockBooks } from './mockData';
import { recordBorrowOnChain, recordReturnOnChain } from '../blockchain/contract';
import type { UserProfile } from './authContext';
import { isDnscEmail } from './validation';

export interface BorrowerBookRecord extends Book {
  id: string;
}

export interface BorrowerTransactionRecord extends Transaction {
  id: string;
  renewalCount?: number;
  returnRequestedAt?: string;
  returnRequestedTime?: string;
  confirmedBy?: string;
  returnedTime?: string;
}

export interface BorrowerProfile extends UserProfile {
  uid: string;
  membershipId: string;
  notificationReadIds?: string[];
  approvedAt?: unknown;
}

export interface FineRecord {
  id: string;
  borrowerId: string;
  borrowerName: string;
  bookId: string;
  bookTitle: string;
  amount: number;
  status: 'unpaid' | 'paid';
  reason: string;
  type: 'late_return' | 'lost' | 'damaged' | 'worn';
  relatedTransactionId: string;
}

const USERS_COLLECTION = 'users';
const BOOKS_COLLECTION = 'books';
const BORROWINGS_COLLECTION = 'borrowings';
const FINES_COLLECTION = 'fines';
const TRANSACTIONS_COLLECTION = BORROWINGS_COLLECTION;
export type BookCondition = 'good' | 'worn' | 'damaged';
const BORROW_DAYS = 7;
export const LATE_FINE_PER_DAY = 50;
const LOST_FINE_AMOUNT = 500;
export const DAMAGED_FINE_AMOUNT = 250;
export const WORN_FINE_AMOUNT = 100;

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function dueDateFromToday(days = BORROW_DAYS) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function timeString() {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function daysLate(dueDate: string, returnedDate = todayString()) {
  const due = new Date(`${dueDate}T00:00:00`);
  const returned = new Date(`${returnedDate}T00:00:00`);
  return Math.max(0, Math.ceil((returned.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
}

export function computeIsOverdue(dueDate: string, status: string, now: Date, returnDate?: string): boolean {
  if (status === 'returned') return false;
  if (returnDate) return false;
  const today = now.toLocaleDateString('en-CA');
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return today > dueDate;
  const due = new Date(dueDate);
  if (isNaN(due.getTime())) return false;
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  return nowDay > dueDay;
}

function isActiveBorrowStatus(status?: string) {
  return status === 'borrowed' || status === 'overdue' || status === 'pending' || status === 'return_pending';
}

async function getActiveBorrowingForBook(bookId: string): Promise<BorrowerTransactionRecord | null> {
  const snapshot = await getDocs(query(collection(db, BORROWINGS_COLLECTION), where('bookId', '==', bookId)));
  const active = snapshot.docs.map(mapTransactionDoc).find((transaction) => isActiveBorrowStatus(transaction.status) && transaction.transactionType !== 'report');
  return active ?? null;
}

async function getOpenBorrowingForBookAndBorrower(bookId: string, borrowerId: string): Promise<BorrowerTransactionRecord | null> {
  const snapshot = await getDocs(query(collection(db, BORROWINGS_COLLECTION), where('bookId', '==', bookId), where('borrowerId', '==', borrowerId)));
  const active = snapshot.docs.map(mapTransactionDoc).find((transaction) => isActiveBorrowStatus(transaction.status) && transaction.transactionType !== 'report');
  return active ?? null;
}

function formatDateValue(value: unknown): string {
  if (!value) return '—';
  if (value instanceof Timestamp) return value.toDate().toLocaleDateString();
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString();
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleDateString();
  }
  return String(value);
}

function formatTimeValue(value: unknown): string {
  if (!value) return '—';
  if (value instanceof Timestamp) return value.toDate().toLocaleTimeString();
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleTimeString();
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleTimeString();
  }
  return String(value);
}

function mapBookData(id: string, data: DocumentData): BorrowerBookRecord {
  return {
    id,
    title: data.title ?? '',
    author: data.author ?? '',
    genre: data.genre ?? '',
    isbn: data.isbn ?? '',
    publishedYear: data.publishedYear ?? new Date().getFullYear(),
    totalCopies: data.totalCopies ?? 0,
    availableCopies: data.availableCopies ?? 0,
    coverImage: data.coverImage ?? '',
    description: data.description,
  };
}

function mapBookDoc(snapshot: QueryDocumentSnapshot<DocumentData>): BorrowerBookRecord {
  return mapBookData(snapshot.id, snapshot.data());
}

function mapTransactionDoc(snapshot: QueryDocumentSnapshot<DocumentData>): BorrowerTransactionRecord {
  const data = snapshot.data();
  const borrowDateValue = data.borrowDate ?? data.borrowedAt ?? data.createdAt;
  const borrowTimeValue = data.borrowTime ?? data.borrowedAt ?? data.createdAt;
  const returnDateValue = data.returnDate ?? data.returnedAt;

  return {
    id: snapshot.id,
    bookId: data.bookId ?? '',
    bookTitle: data.bookTitle ?? data.title ?? '',
    borrowerId: data.borrowerId ?? '',
    borrowerName: data.borrowerName ?? data.borrowerEmail ?? '',
    borrowDate: typeof borrowDateValue === 'string' ? borrowDateValue : formatDateValue(borrowDateValue),
    borrowTime: typeof borrowTimeValue === 'string' ? borrowTimeValue : formatTimeValue(borrowTimeValue),
    dueDate: typeof data.dueDate === 'string' ? data.dueDate : formatDateValue(data.dueDate),
    returnDate: returnDateValue ? (typeof returnDateValue === 'string' ? returnDateValue : formatDateValue(returnDateValue)) : undefined,
    status: data.status ?? 'borrowed',
    blockchainHash: data.blockchainHash ?? '',
    transactionType: data.transactionType ?? 'borrow',
    penaltyAmount: data.penaltyAmount ?? 0,
    issueType: data.issueType,
    returnCondition: data.returnCondition as BookCondition | undefined,
    renewalCount: typeof data.renewalCount === 'number' ? data.renewalCount : 0,
  };
}

function healStaleReturnedTransactions(docs: QueryDocumentSnapshot<DocumentData>[]): void {
  docs.forEach((docSnap) => {
    const data = docSnap.data();
    const returnDateValue = data.returnDate ?? data.returnedAt;
    if (returnDateValue && data.status !== 'returned') {
      updateDoc(doc(db, BORROWINGS_COLLECTION, docSnap.id), {
        status: 'returned',
        transactionType: 'return',
      }).catch(() => {});
    }
  });
}

function mapUserProfile(snapshot: QueryDocumentSnapshot<DocumentData>): BorrowerProfile {
  const data = snapshot.data() as UserProfile & { notificationReadIds?: string[]; verified?: boolean; status?: string; approvedAt?: unknown };
  return {
    uid: snapshot.id,
    email: data.email ?? '',
    role: data.role ?? 'borrower',
    displayName: data.displayName,
    membershipId: data.membershipId ?? snapshot.id.slice(0, 8).toUpperCase(),
    joinDate: data.joinDate ?? todayString(),
    notificationReadIds: Array.isArray(data.notificationReadIds) ? data.notificationReadIds : [],
    verified: data.verified,
    status: data.status,
    approvedAt: data.approvedAt,
  };
}

function seedBooksFromMockData(): BorrowerBookRecord[] {
  return mockBooks.map((book) => ({ ...book }));
}

async function ensureBooksSeededIfEmpty(): Promise<BorrowerBookRecord[]> {
  const booksRef = collection(db, BOOKS_COLLECTION);
  const snapshot = await getDocs(booksRef);

  if (!snapshot.empty) {
    return snapshot.docs.map(mapBookDoc);
  }

  await Promise.all(mockBooks.map((book) => setDoc(doc(db, BOOKS_COLLECTION, book.id), book, { merge: true })));
  return seedBooksFromMockData();
}

async function getOutstandingFineTotal(borrowerId: string): Promise<number> {
  const snapshot = await getDocs(query(collection(db, FINES_COLLECTION), where('borrowerId', '==', borrowerId), where('status', '==', 'unpaid')));
  return snapshot.docs.reduce((sum, item) => sum + Number(item.data().amount ?? 0), 0);
}

export function subscribeBorrowerBooks(
  onData: (books: BorrowerBookRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, BOOKS_COLLECTION),
    async (snapshot) => {
      try {
        if (snapshot.empty) {
          const seededBooks = await ensureBooksSeededIfEmpty();
          onData(seededBooks);
          return;
        }

        onData(snapshot.docs.map(mapBookDoc));
      } catch (error) {
        onError?.(error as Error);
      }
    },
    (error) => onError?.(error as Error)
  );
}

export async function getBorrowerProfileByUid(uid: string): Promise<BorrowerProfile | null> {
  const snapshot = await getDoc(doc(db, USERS_COLLECTION, uid));
  if (!snapshot.exists()) return null;
  const data = snapshot.data() as UserProfile;
  return {
    uid,
    email: data.email ?? '',
    role: data.role ?? 'borrower',
    displayName: data.displayName,
    membershipId: data.membershipId ?? uid.slice(0, 8).toUpperCase(),
    joinDate: data.joinDate ?? todayString(),
  };
}

export async function getBorrowerBooks(): Promise<BorrowerBookRecord[]> {
  const snapshot = await getDocs(collection(db, BOOKS_COLLECTION));

  if (!snapshot.empty) {
    return snapshot.docs.map(mapBookDoc);
  }

  return ensureBooksSeededIfEmpty();
}

export async function getBooksOrMockBooks(): Promise<BorrowerBookRecord[]> {
  return getBorrowerBooks();
}

export async function getAllBooks(): Promise<BorrowerBookRecord[]> {
  return getBorrowerBooks();
}

export async function getBorrowerTransactions(borrowerId: string): Promise<BorrowerTransactionRecord[]> {
  const q = query(collection(db, BORROWINGS_COLLECTION), where('borrowerId', '==', borrowerId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(mapTransactionDoc);
}

export async function getAllTransactions(): Promise<BorrowerTransactionRecord[]> {
  const snapshot = await getDocs(query(collection(db, BORROWINGS_COLLECTION), orderBy('createdAt', 'desc')));
  return snapshot.docs.map(mapTransactionDoc);
}

export async function subscribeBorrowerData(
  uid: string,
  onData: (data: { profile: BorrowerProfile | null; books: BorrowerBookRecord[]; transactions: BorrowerTransactionRecord[] }) => void,
  onError?: (error: Error) => void
): Promise<() => void> {
  const profileRef = doc(db, USERS_COLLECTION, uid);

  let latestProfile: BorrowerProfile | null = null;
  let latestBooks: BorrowerBookRecord[] = [];
  let latestTransactions: BorrowerTransactionRecord[] = [];

  const emitData = () => {
    onData({
      profile: latestProfile,
      books: latestBooks,
      transactions: latestTransactions,
    });
  };

  const unsubscribeBooks = subscribeBorrowerBooks(
    (books) => {
      latestBooks = books;
      emitData();
    },
    onError
  );

  const unsubscribeTransactions = onSnapshot(
    collection(db, BORROWINGS_COLLECTION),
    (transactionsSnap) => {
      healStaleReturnedTransactions(transactionsSnap.docs);
      const allTransactions = transactionsSnap.docs.map(mapTransactionDoc);
      latestTransactions = allTransactions.filter(
        (transaction) =>
          transaction.borrowerId === uid ||
          transaction.borrowerId === latestProfile?.membershipId ||
          transaction.borrowerName === latestProfile?.displayName ||
          transaction.borrowerName === latestProfile?.email
      );
      emitData();
    },
    (error) => onError?.(error as Error)
  );

  const unsubscribeProfile = onSnapshot(
    profileRef,
    (profileSnap) => {
      latestProfile = profileSnap.exists() ? mapUserProfile(profileSnap) : null;
      emitData();
    },
    (error) => onError?.(error as Error)
  );

  return () => {
    unsubscribeBooks();
    unsubscribeTransactions();
    unsubscribeProfile();
  };
}

export async function subscribeLibrarianData(
  onData: (data: { books: BorrowerBookRecord[]; transactions: BorrowerTransactionRecord[]; users: BorrowerProfile[] }) => void,
  onError?: (error: Error) => void
): Promise<() => void> {
  const transactionsQuery = query(collection(db, BORROWINGS_COLLECTION), orderBy('createdAt', 'desc'));
  const usersQuery = query(collection(db, USERS_COLLECTION));

  let latestBooks: BorrowerBookRecord[] = [];
  let latestTransactions: BorrowerTransactionRecord[] = [];
  let latestUsers: BorrowerProfile[] = [];

  const emitData = () => {
    onData({
      books: latestBooks,
      transactions: latestTransactions,
      users: latestUsers,
    });
  };

  const unsubscribeBooks = subscribeBorrowerBooks(
    (books) => {
      latestBooks = books;
      emitData();
    },
    onError
  );

  const unsubscribeTransactions = onSnapshot(
    transactionsQuery,
    (transactionsSnap) => {
      healStaleReturnedTransactions(transactionsSnap.docs);
      latestTransactions = transactionsSnap.docs.map(mapTransactionDoc);
      emitData();
    },
    (error) => onError?.(error as Error)
  );

  const unsubscribeUsers = onSnapshot(
    usersQuery,
    (usersSnap) => {
      latestUsers = usersSnap.docs.map(mapUserProfile);
      emitData();
    },
    (error) => onError?.(error as Error)
  );

  return () => {
    unsubscribeBooks();
    unsubscribeTransactions();
    unsubscribeUsers();
  };
}

export async function borrowBookForBorrower(params: {
  uid: string;
  membershipId: string;
  borrowerName: string;
  borrowerEmail?: string;
  book: BorrowerBookRecord;
}): Promise<BorrowerTransactionRecord> {
  const pendingFine = await getOutstandingFineTotal(params.uid);
  if (pendingFine > 0) {
    throw new Error('Outstanding fines must be paid before borrowing');
  }

  const settings = await getLibrarySettings();

  const activeBorrowsSnap = await getDocs(query(
    collection(db, BORROWINGS_COLLECTION),
    where('borrowerId', '==', params.uid)
  ));
  const activeBorrowCount = activeBorrowsSnap.docs
    .map(mapTransactionDoc)
    .filter((t) => isActiveBorrowStatus(t.status) && t.transactionType !== 'report').length;
  if (activeBorrowCount >= settings.maxBooksPerBorrower) {
    throw new Error(`Borrow limit reached. You can borrow at most ${settings.maxBooksPerBorrower} book(s) at a time.`);
  }

  const dueDate = dueDateFromToday(settings.maxBorrowDays);
  return borrowBook({
    borrowerId: params.uid,
    borrowerName: params.borrowerName,
    book: params.book,
    dueDate,
  });
}

export async function borrowBook(params: {
  borrowerId: string;
  borrowerName: string;
  book: BorrowerBookRecord;
  dueDate: string;
}): Promise<BorrowerTransactionRecord> {
  const transactionId = `T${Date.now()}`;
  const borrowDate = todayString();
  const borrowTime = timeString();
  const blockchainHash = await generateBlockchainHash(`${transactionId}-${params.book.id}-${params.borrowerId}-borrow`);

  const transaction: BorrowerTransactionRecord = {
    id: transactionId,
    bookId: params.book.id,
    bookTitle: params.book.title,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    borrowDate,
    borrowTime,
    dueDate: params.dueDate,
    status: 'borrowed',
    blockchainHash,
    transactionType: 'borrow',
    penaltyAmount: 0,
  };

  await runTransaction(db, async (transactionRunner) => {
    const bookRef = doc(db, BOOKS_COLLECTION, params.book.id);
    const bookSnap = await transactionRunner.get(bookRef);

    if (!bookSnap.exists()) {
      throw new Error('Book not found');
    }

    const bookData = bookSnap.data() as BorrowerBookRecord;
    if ((bookData.availableCopies ?? 0) <= 0) {
      throw new Error('Book is not available');
    }

    const activeBorrowing = await getActiveBorrowingForBook(params.book.id);
    if (activeBorrowing) {
      throw new Error('Book is already borrowed');
    }

    transactionRunner.update(bookRef, {
      availableCopies: (bookData.availableCopies ?? 0) - 1,
    });

    transactionRunner.set(doc(db, BORROWINGS_COLLECTION, transactionId), {
      ...transaction,
      createdAt: serverTimestamp(),
    });
  });

  // Record on blockchain
  try {
    console.log('Recording borrow on blockchain...', {
      bookId: transaction.bookId,
      borrower: transaction.borrowerId,
      contractAddress: import.meta.env.VITE_LIBRARY_AUDIT_CONTRACT_ADDRESS,
    });
    
    const onChainBorrow = await recordBorrowOnChain({
      bookId: transaction.bookId,
      borrower: transaction.borrowerId,
      timestamp: Date.now(),
      txId: transaction.id,
    });

    if (onChainBorrow) {
      console.log('Blockchain record success:', onChainBorrow.hash);
      transaction.blockchainHash = onChainBorrow.hash;
      await updateDoc(doc(db, BORROWINGS_COLLECTION, transaction.id), {
        blockchainHash: onChainBorrow.hash,
      });
    } else {
      console.warn('Blockchain record returned null - contract address may be empty');
    }
  } catch (error) {
    console.error('Blockchain recording failed:', error);
  }

  return transaction;
}

export async function returnBorrowedBook(params: {
  transaction: BorrowerTransactionRecord;
}): Promise<BorrowerTransactionRecord> {
  const result = await returnBook({
    transactionId: params.transaction.id,
    borrowerId: params.transaction.borrowerId,
  });
  await notifyNextReservation(result.bookId).catch(() => {});
  return result;
}

export async function returnBook(params: {
  transactionId: string;
  borrowerId: string;
}): Promise<BorrowerTransactionRecord> {
  const returnedAt = todayString();
  const returnedTime = timeString();

  let updatedTransaction: BorrowerTransactionRecord | null = null;

  await runTransaction(db, async (transactionRunner) => {
    const transactionRef = doc(db, BORROWINGS_COLLECTION, params.transactionId);
    const transactionSnap = await transactionRunner.get(transactionRef);

    if (!transactionSnap.exists()) {
      throw new Error('Transaction not found');
    }

    const existingTransaction = transactionSnap.data() as BorrowerTransactionRecord;
    if (existingTransaction.borrowerId !== params.borrowerId) {
      throw new Error('Unauthorized return');
    }

    if (!isActiveBorrowStatus(existingTransaction.status)) {
      updatedTransaction = existingTransaction;
      return;
    }

    const bookRef = doc(db, BOOKS_COLLECTION, existingTransaction.bookId);
    const bookSnap = await transactionRunner.get(bookRef);

    if (bookSnap.exists()) {
      const bookData = bookSnap.data() as BorrowerBookRecord;
      transactionRunner.update(bookRef, {
        availableCopies: (bookData.availableCopies ?? 0) + 1,
      });
    }

    const lateDays = daysLate(existingTransaction.dueDate, returnedAt);
    const penaltyAmount = lateDays > 0 ? lateDays * LATE_FINE_PER_DAY : 0;
    const returnHash = await generateBlockchainHash(`${existingTransaction.id}-${existingTransaction.bookId}-${existingTransaction.borrowerId}-return`);

    updatedTransaction = {
      ...existingTransaction,
      returnDate: returnedAt,
      status: 'returned',
      transactionType: 'return',
      blockchainHash: returnHash,
      penaltyAmount,
    };

    transactionRunner.update(transactionRef, {
      returnDate: returnedAt,
      status: 'returned',
      transactionType: 'return',
      blockchainHash: returnHash,
      returnedTime,
      penaltyAmount,
    });

    if (penaltyAmount > 0) {
      const fineRef = doc(db, FINES_COLLECTION, `${existingTransaction.id}-late`);
      transactionRunner.set(fineRef, {
        id: `${existingTransaction.id}-late`,
        borrowerId: existingTransaction.borrowerId,
        borrowerName: existingTransaction.borrowerName,
        bookId: existingTransaction.bookId,
        bookTitle: existingTransaction.bookTitle,
        amount: penaltyAmount,
        status: 'unpaid',
        reason: `Late return for ${existingTransaction.bookTitle}`,
        type: 'late_return',
        relatedTransactionId: existingTransaction.id,
        createdAt: serverTimestamp(),
      });
    }
  });

  if (updatedTransaction) {
    const finalizedTransaction = updatedTransaction as BorrowerTransactionRecord;

    const reqSnap = await getDocs(
      query(
        collection(db, BORROW_REQUESTS_COLLECTION),
        where('transactionId', '==', params.transactionId),
        where('status', '==', 'approved')
      )
    );
    await Promise.all(reqSnap.docs.map((d) => updateDoc(d.ref, { status: 'completed' })));

    // Record on blockchain
    try {
      console.log('Recording return on blockchain...', {
        bookId: finalizedTransaction.bookId,
        borrower: finalizedTransaction.borrowerId,
        contractAddress: import.meta.env.VITE_LIBRARY_AUDIT_CONTRACT_ADDRESS,
      });
      
      const onChainReturn = await recordReturnOnChain({
        bookId: finalizedTransaction.bookId,
        borrower: finalizedTransaction.borrowerId,
        timestamp: Date.now(),
        txId: finalizedTransaction.id,
      });

      if (onChainReturn) {
        console.log('Blockchain return success:', onChainReturn.hash);
        finalizedTransaction.blockchainHash = onChainReturn.hash;
        await updateDoc(doc(db, BORROWINGS_COLLECTION, finalizedTransaction.id), {
          blockchainHash: onChainReturn.hash,
        });
      } else {
        console.warn('Blockchain return returned null - contract address may be empty');
      }
    } catch (error) {
      console.error('Blockchain return recording failed:', error);
    }

    return finalizedTransaction;
  }

  const snapshot = await getDoc(doc(db, BORROWINGS_COLLECTION, params.transactionId));
  if (!snapshot.exists()) {
    throw new Error('Transaction not found');
  }
  return mapTransactionDoc(snapshot as QueryDocumentSnapshot<DocumentData>);
}

export async function returnBookWithCondition(params: {
  transactionId: string;
  condition: BookCondition;
}): Promise<BorrowerTransactionRecord> {
  const returnedAt = todayString();
  const returnedTime = timeString();
  let updatedTransaction: BorrowerTransactionRecord | null = null;

  await runTransaction(db, async (tx) => {
    const transactionRef = doc(db, BORROWINGS_COLLECTION, params.transactionId);
    const transactionSnap = await tx.get(transactionRef);

    if (!transactionSnap.exists()) throw new Error('Transaction not found');

    const existing = transactionSnap.data() as BorrowerTransactionRecord;
    if (!isActiveBorrowStatus(existing.status)) {
      updatedTransaction = existing;
      return;
    }

    const bookRef = doc(db, BOOKS_COLLECTION, existing.bookId);
    const bookSnap = await tx.get(bookRef);
    if (bookSnap.exists()) {
      const bookData = bookSnap.data() as BorrowerBookRecord;
      tx.update(bookRef, { availableCopies: (bookData.availableCopies ?? 0) + 1 });
    }

    const lateDays = daysLate(existing.dueDate, returnedAt);
    const lateFine = lateDays > 0 ? lateDays * LATE_FINE_PER_DAY : 0;
    const conditionFine =
      params.condition === 'damaged' ? DAMAGED_FINE_AMOUNT :
      params.condition === 'worn' ? WORN_FINE_AMOUNT : 0;
    const totalPenalty = lateFine + conditionFine;
    const returnHash = await generateBlockchainHash(`${existing.id}-${existing.bookId}-${existing.borrowerId}-return`);

    updatedTransaction = {
      ...existing,
      returnDate: returnedAt,
      returnCondition: params.condition,
      status: 'returned',
      transactionType: 'return',
      blockchainHash: returnHash,
      penaltyAmount: totalPenalty,
    };

    tx.update(transactionRef, {
      returnDate: returnedAt,
      returnCondition: params.condition,
      status: 'returned',
      transactionType: 'return',
      blockchainHash: returnHash,
      returnedTime,
      penaltyAmount: totalPenalty,
    });

    if (lateFine > 0) {
      const lateFineRef = doc(db, FINES_COLLECTION, `${existing.id}-late`);
      tx.set(lateFineRef, {
        id: `${existing.id}-late`,
        borrowerId: existing.borrowerId,
        borrowerName: existing.borrowerName,
        bookId: existing.bookId,
        bookTitle: existing.bookTitle,
        amount: lateFine,
        status: 'unpaid',
        reason: `Late return for ${existing.bookTitle} (${lateDays} day${lateDays !== 1 ? 's' : ''})`,
        type: 'late_return',
        relatedTransactionId: existing.id,
        createdAt: serverTimestamp(),
      });
    }

    if (conditionFine > 0) {
      const conditionFineRef = doc(db, FINES_COLLECTION, `${existing.id}-condition`);
      tx.set(conditionFineRef, {
        id: `${existing.id}-condition`,
        borrowerId: existing.borrowerId,
        borrowerName: existing.borrowerName,
        bookId: existing.bookId,
        bookTitle: existing.bookTitle,
        amount: conditionFine,
        status: 'unpaid',
        reason: `Book returned in ${params.condition} condition: ${existing.bookTitle}`,
        type: params.condition === 'damaged' ? 'damaged' : 'worn',
        relatedTransactionId: existing.id,
        createdAt: serverTimestamp(),
      });
    }
  });

  if (updatedTransaction) {
    const finalized = updatedTransaction as BorrowerTransactionRecord;
    const onChainReturn = await recordReturnOnChain({
      bookId: finalized.bookId,
      borrower: finalized.borrowerId,
      timestamp: Date.now(),
      txId: finalized.id,
    });
    if (onChainReturn) {
      finalized.blockchainHash = onChainReturn.hash;
      await updateDoc(doc(db, BORROWINGS_COLLECTION, finalized.id), {
        blockchainHash: onChainReturn.hash,
      });
    }
    return finalized;
  }

  const snapshot = await getDoc(doc(db, BORROWINGS_COLLECTION, params.transactionId));
  if (!snapshot.exists()) throw new Error('Transaction not found');
  return mapTransactionDoc(snapshot as QueryDocumentSnapshot<DocumentData>);
}

export async function reportLostOrDamagedBook(params: {
  borrowerId: string;
  borrowerName: string;
  bookId: string;
  bookTitle: string;
  issueType: 'lost' | 'damaged';
  details: string;
  estimatedFee?: number;
}): Promise<BorrowerTransactionRecord> {
  const amount = params.estimatedFee ?? (params.issueType === 'lost' ? LOST_FINE_AMOUNT : DAMAGED_FINE_AMOUNT);
  const reportId = `R${Date.now()}`;
  const blockchainHash = await generateBlockchainHash(`${reportId}-${params.bookId}-${params.borrowerId}-${params.issueType}`);

  const activeBorrowing = await getOpenBorrowingForBookAndBorrower(params.bookId, params.borrowerId);
  if (!activeBorrowing) {
    throw new Error('Only an active borrower can report a lost or damaged book');
  }

  const record: BorrowerTransactionRecord = {
    id: reportId,
    bookId: params.bookId,
    bookTitle: params.bookTitle,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    borrowDate: todayString(),
    borrowTime: timeString(),
    dueDate: todayString(),
    status: params.issueType,
    blockchainHash,
    transactionType: 'report',
    penaltyAmount: amount,
    issueType: params.issueType,
  };

  await setDoc(doc(db, BORROWINGS_COLLECTION, reportId), {
    ...record,
    details: params.details,
    createdAt: serverTimestamp(),
  });

  await setDoc(doc(db, FINES_COLLECTION, reportId), {
    id: reportId,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    bookId: params.bookId,
    bookTitle: params.bookTitle,
    amount,
    status: 'unpaid',
    reason: `${params.issueType === 'lost' ? 'Lost' : 'Damaged'} book report: ${params.details}`,
    type: params.issueType,
    relatedTransactionId: reportId,
    createdAt: serverTimestamp(),
  });

  await updateDoc(doc(db, BOOKS_COLLECTION, params.bookId), {
    availableCopies: 0,
  });

  return record;
}

export function subscribeBorrowerFines(
  borrowerId: string,
  onData: (fines: FineRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, FINES_COLLECTION), where('borrowerId', '==', borrowerId)),
    (snapshot) => {
      onData(
        snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            borrowerId: data.borrowerId ?? '',
            borrowerName: data.borrowerName ?? '',
            bookId: data.bookId ?? '',
            bookTitle: data.bookTitle ?? '',
            amount: Number(data.amount ?? 0),
            status: (data.status ?? 'unpaid') as 'unpaid' | 'paid',
            reason: data.reason ?? '',
            type: (data.type ?? 'late_return') as 'late_return' | 'lost' | 'damaged' | 'worn',
            relatedTransactionId: data.relatedTransactionId ?? '',
          };
        })
      );
    },
    (error) => onError?.(error as Error)
  );
}

export async function payFine(fineId: string): Promise<void> {
  const fineRef = doc(db, FINES_COLLECTION, fineId);
  const fineSnap = await getDoc(fineRef);

  if (!fineSnap.exists()) {
    throw new Error('Fine not found');
  }

  await updateDoc(fineRef, {
    status: 'paid',
    paidAt: serverTimestamp(),
  });
}

export async function seedBorrowerBook(book: BorrowerBookRecord): Promise<void> {
  await setDoc(doc(db, BOOKS_COLLECTION, book.id), book, { merge: true });
}

export async function seedBorrowerProfile(profile: BorrowerProfile): Promise<void> {
  await setDoc(doc(db, USERS_COLLECTION, profile.uid), profile, { merge: true });
}

export async function markBorrowerNotificationsRead(uid: string, notificationIds: string[]): Promise<void> {
  if (!notificationIds.length) return;
  await updateDoc(doc(db, USERS_COLLECTION, uid), {
    notificationReadIds: arrayUnion(...notificationIds),
  });
}

// ── Library Settings ──────────────────────────────────────────────────────────

const SETTINGS_COLLECTION = 'settings';
const SETTINGS_DOC_ID = 'library';

export interface LibrarySettings {
  maxBorrowDays: number;
  maxBooksPerBorrower: number;
  lateFinePerDay: number;
  damagedFine: number;
  wornFine: number;
  renewalExtensionDays: number;
}

export const DEFAULT_LIBRARY_SETTINGS: LibrarySettings = {
  maxBorrowDays: 7,
  maxBooksPerBorrower: 3,
  lateFinePerDay: 50,
  damagedFine: 250,
  wornFine: 100,
  renewalExtensionDays: 7,
};

export async function getLibrarySettings(): Promise<LibrarySettings> {
  const snap = await getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID));
  if (!snap.exists()) return { ...DEFAULT_LIBRARY_SETTINGS };
  return { ...DEFAULT_LIBRARY_SETTINGS, ...(snap.data() as Partial<LibrarySettings>) };
}

export function subscribeLibrarySettings(
  onData: (settings: LibrarySettings) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID),
    (snap) => onData(snap.exists() ? { ...DEFAULT_LIBRARY_SETTINGS, ...(snap.data() as Partial<LibrarySettings>) } : { ...DEFAULT_LIBRARY_SETTINGS }),
    (e) => onError?.(e)
  );
}

export async function saveLibrarySettings(settings: LibrarySettings): Promise<void> {
  await setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), settings, { merge: true });
}

// ── Reservations ──────────────────────────────────────────────────────────────

const RESERVATIONS_COLLECTION = 'reservations';

export interface ReservationRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  status: 'active' | 'notified' | 'cancelled' | 'fulfilled';
  createdAt: string;
  notifiedAt?: string;
  coverImage?: string;
}

function mapReservationDoc(snap: QueryDocumentSnapshot<DocumentData>): ReservationRecord {
  const d = snap.data();
  return {
    id: snap.id,
    bookId: d.bookId ?? '',
    bookTitle: d.bookTitle ?? '',
    borrowerId: d.borrowerId ?? '',
    borrowerName: d.borrowerName ?? '',
    status: d.status ?? 'active',
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : formatDateValue(d.createdAt),
    notifiedAt: d.notifiedAt ? (typeof d.notifiedAt === 'string' ? d.notifiedAt : formatDateValue(d.notifiedAt)) : undefined,
    coverImage: d.coverImage,
  };
}

export async function reserveBook(params: {
  borrowerId: string;
  borrowerName: string;
  bookId: string;
  bookTitle: string;
  coverImage?: string;
}): Promise<ReservationRecord> {
  const existing = await getDocs(query(
    collection(db, RESERVATIONS_COLLECTION),
    where('bookId', '==', params.bookId),
    where('borrowerId', '==', params.borrowerId),
    where('status', 'in', ['active', 'notified'])
  ));
  if (!existing.empty) throw new Error('You already have an active reservation for this book.');

  const id = `RES${Date.now()}`;
  const record: ReservationRecord = {
    id,
    bookId: params.bookId,
    bookTitle: params.bookTitle,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    status: 'active',
    createdAt: todayString(),
    coverImage: params.coverImage,
  };
  await setDoc(doc(db, RESERVATIONS_COLLECTION, id), { ...record, createdAt: serverTimestamp() });
  return record;
}

export async function cancelReservation(reservationId: string, borrowerId: string): Promise<void> {
  const ref = doc(db, RESERVATIONS_COLLECTION, reservationId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Reservation not found.');
  if (snap.data().borrowerId !== borrowerId) throw new Error('Unauthorized.');
  await updateDoc(ref, { status: 'cancelled' });
}

export async function fulfillReservation(reservationId: string): Promise<void> {
  await updateDoc(doc(db, RESERVATIONS_COLLECTION, reservationId), { status: 'fulfilled' });
}

export function subscribeUserReservations(
  borrowerId: string,
  onData: (reservations: ReservationRecord[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, RESERVATIONS_COLLECTION), where('borrowerId', '==', borrowerId)),
    (snap) => onData(snap.docs.map(mapReservationDoc)),
    (e) => onError?.(e)
  );
}

async function notifyNextReservation(bookId: string): Promise<void> {
  const snap = await getDocs(query(
    collection(db, RESERVATIONS_COLLECTION),
    where('bookId', '==', bookId),
    where('status', '==', 'active'),
    orderBy('createdAt', 'asc')
  ));
  if (snap.empty) return;
  const first = snap.docs[0];
  await updateDoc(first.ref, { status: 'notified', notifiedAt: serverTimestamp() });
}

// ── Loan Renewal ──────────────────────────────────────────────────────────────

export async function renewLoan(params: {
  transactionId: string;
  borrowerId: string;
}): Promise<{ newDueDate: string }> {
  const ref = doc(db, BORROWINGS_COLLECTION, params.transactionId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Transaction not found.');

  const data = snap.data() as BorrowerTransactionRecord & { renewalCount?: number };
  if (data.borrowerId !== params.borrowerId) throw new Error('Unauthorized.');
  if (!isActiveBorrowStatus(data.status)) throw new Error('This loan is not active.');
  if ((data.renewalCount ?? 0) >= 1) throw new Error('This loan has already been renewed once.');

  const activeRes = await getDocs(query(
    collection(db, RESERVATIONS_COLLECTION),
    where('bookId', '==', data.bookId),
    where('status', '==', 'active')
  ));
  if (!activeRes.empty) throw new Error('Cannot renew: another borrower has reserved this book.');

  const settings = await getLibrarySettings();
  const currentDue = new Date(`${data.dueDate}T00:00:00`);
  const base = currentDue > new Date() ? currentDue : new Date();
  base.setDate(base.getDate() + settings.renewalExtensionDays);
  const newDueDate = base.toISOString().slice(0, 10);

  await updateDoc(ref, { dueDate: newDueDate, renewalCount: 1 });
  return { newDueDate };
}

export async function returnBookWithConditionAndNotify(params: {
  transactionId: string;
  condition: BookCondition;
}): Promise<BorrowerTransactionRecord> {
  const result = await returnBookWithCondition(params);
  await notifyNextReservation(result.bookId).catch(() => {});
  return result;
}

// ── Ratings ───────────────────────────────────────────────────────────────────

const RATINGS_COLLECTION = 'ratings';

export interface RatingRecord {
  id: string;
  bookId: string;
  userId: string;
  rating: number;
  review?: string;
  borrowerName: string;
  createdAt: string;
}

export async function submitRating(params: {
  bookId: string;
  userId: string;
  borrowerName: string;
  rating: number;
  review?: string;
}): Promise<void> {
  const existing = await getDocs(query(
    collection(db, RATINGS_COLLECTION),
    where('bookId', '==', params.bookId),
    where('userId', '==', params.userId)
  ));
  const payload = {
    bookId: params.bookId,
    userId: params.userId,
    borrowerName: params.borrowerName,
    rating: params.rating,
    review: params.review ?? '',
    createdAt: serverTimestamp(),
  };
  if (!existing.empty) {
    await updateDoc(existing.docs[0].ref, payload);
  } else {
    await addDoc(collection(db, RATINGS_COLLECTION), payload);
  }
}

export function subscribeAllRatings(
  onData: (ratings: RatingRecord[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, RATINGS_COLLECTION),
    (snap) => onData(snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        bookId: data.bookId ?? '',
        userId: data.userId ?? '',
        borrowerName: data.borrowerName ?? '',
        rating: data.rating ?? 0,
        review: data.review ?? '',
        createdAt: formatDateValue(data.createdAt),
      };
    })),
    (e) => onError?.(e)
  );
}

// ── Wishlist ──────────────────────────────────────────────────────────────────

const WISHLIST_COLLECTION = 'wishlist';

export interface WishlistRecord {
  id: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  author?: string;
  genre?: string;
  coverImage?: string;
  isbn?: string;
  addedAt: string;
}

export async function addToWishlist(params: {
  userId: string;
  bookId: string;
  bookTitle: string;
  author?: string;
  genre?: string;
  coverImage?: string;
  isbn?: string;
}): Promise<void> {
  const existing = await getDocs(query(
    collection(db, WISHLIST_COLLECTION),
    where('userId', '==', params.userId),
    where('bookId', '==', params.bookId)
  ));
  if (!existing.empty) return;
  await addDoc(collection(db, WISHLIST_COLLECTION), { ...params, addedAt: serverTimestamp() });
}

export async function removeFromWishlist(wishlistId: string): Promise<void> {
  await deleteDoc(doc(db, WISHLIST_COLLECTION, wishlistId));
}

export function subscribeUserWishlist(
  userId: string,
  onData: (items: WishlistRecord[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, WISHLIST_COLLECTION), where('userId', '==', userId)),
    (snap) => onData(snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId ?? '',
        bookId: data.bookId ?? '',
        bookTitle: data.bookTitle ?? '',
        author: data.author ?? '',
        genre: data.genre ?? '',
        coverImage: data.coverImage ?? '',
        isbn: data.isbn ?? '',
        addedAt: formatDateValue(data.addedAt),
      };
    })),
    (e) => onError?.(e)
  );
}

// ── Unauthorized-User Purge ────────────────────────────────────────────────────

export interface PurgeResult {
  removedUsers: number;
  removedTransactions: number;
  removedFines: number;
  removedReservations: number;
  removedViolations: number;
  removedWishlists: number;
  removedRatings: number;
}

export async function purgeUnauthorizedBorrowers(): Promise<PurgeResult> {
  const result: PurgeResult = {
    removedUsers: 0,
    removedTransactions: 0,
    removedFines: 0,
    removedReservations: 0,
    removedViolations: 0,
    removedWishlists: 0,
    removedRatings: 0,
  };

  const usersSnap = await getDocs(
    query(collection(db, USERS_COLLECTION), where('role', '==', 'borrower'))
  );
  const unauthorized = usersSnap.docs.filter(
    (d) => !isDnscEmail(String(d.data().email ?? ''))
  );

  if (unauthorized.length === 0) return result;

  const deleteAll = async (col: string, field: string, uid: string): Promise<number> => {
    const snap = await getDocs(query(collection(db, col), where(field, '==', uid)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    return snap.size;
  };

  for (const userDoc of unauthorized) {
    const uid = userDoc.id;

    const borrowingsSnap = await getDocs(
      query(collection(db, BORROWINGS_COLLECTION), where('borrowerId', '==', uid))
    );
    for (const bDoc of borrowingsSnap.docs) {
      const data = bDoc.data();
      if (isActiveBorrowStatus(data.status) && data.transactionType !== 'report') {
        const bookRef = doc(db, BOOKS_COLLECTION, data.bookId);
        const bookSnap = await getDoc(bookRef);
        if (bookSnap.exists()) {
          const bookData = bookSnap.data() as BorrowerBookRecord;
          await updateDoc(bookRef, {
            availableCopies: Math.min(
              (bookData.availableCopies ?? 0) + 1,
              bookData.totalCopies ?? 1
            ),
          });
        }
      }
    }
    await Promise.all(borrowingsSnap.docs.map((d) => deleteDoc(d.ref)));
    result.removedTransactions += borrowingsSnap.size;

    result.removedFines += await deleteAll(FINES_COLLECTION, 'borrowerId', uid);
    result.removedReservations += await deleteAll(RESERVATIONS_COLLECTION, 'borrowerId', uid);
    result.removedViolations += await deleteAll('violations', 'userId', uid);
    result.removedWishlists += await deleteAll(WISHLIST_COLLECTION, 'userId', uid);
    result.removedRatings += await deleteAll(RATINGS_COLLECTION, 'userId', uid);

    await deleteDoc(userDoc.ref);
    result.removedUsers += 1;
  }

  return result;
}

// ── Borrow Requests & Library Notifications ──────────────────────────────────
const BORROW_REQUESTS_COLLECTION = 'borrow_requests';
const NOTIFICATIONS_COLLECTION = 'notifications';

export interface BorrowRequest {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor?: string;
  bookCover?: string;
  borrowerId: string;
  borrowerName: string;
  borrowerEmail?: string;
  membershipId?: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  requestedAt: string;
  processedAt?: string;
  rejectionReason?: string;
  transactionId?: string;
}

export interface LibraryNotification {
  id: string;
  type: 'new_book' | 'borrow_approved' | 'borrow_rejected' | 'return_request' | 'return_confirmed';
  title: string;
  message: string;
  targetUserId: string;
  bookId?: string;
  bookTitle?: string;
  bookAuthor?: string;
  bookCover?: string;
  bookGenre?: string;
  transactionId?: string;
  requestId?: string;
  isRead: boolean;
  dismissed?: boolean;
  createdAt: string;
  receiptId?: string;
  approvedBy?: string;
  borrowerName?: string;
  borrowDate?: string;
  dueDate?: string;
  approvedAt?: string;
  showBorrowAnotherButton?: boolean;
}

function mapBorrowRequestDoc(snap: QueryDocumentSnapshot<DocumentData>): BorrowRequest {
  const d = snap.data();
  return {
    id: snap.id,
    bookId: d.bookId ?? '',
    bookTitle: d.bookTitle ?? '',
    bookAuthor: d.bookAuthor,
    bookCover: d.bookCover,
    borrowerId: d.borrowerId ?? '',
    borrowerName: d.borrowerName ?? '',
    borrowerEmail: d.borrowerEmail,
    membershipId: d.membershipId,
    status: d.status ?? 'pending',
    requestedAt: typeof d.requestedAt === 'string' ? d.requestedAt : formatDateValue(d.requestedAt),
    processedAt: d.processedAt
      ? typeof d.processedAt === 'string' ? d.processedAt : formatDateValue(d.processedAt)
      : undefined,
    rejectionReason: d.rejectionReason,
    transactionId: d.transactionId,
  };
}

function mapNotificationDoc(snap: QueryDocumentSnapshot<DocumentData>): LibraryNotification {
  const d = snap.data();
  return {
    id: snap.id,
    type: d.type ?? 'new_book',
    title: d.title ?? '',
    message: d.message ?? '',
    targetUserId: d.targetUserId ?? '',
    bookId: d.bookId,
    bookTitle: d.bookTitle,
    bookAuthor: d.bookAuthor,
    bookCover: d.bookCover,
    bookGenre: d.bookGenre,
    transactionId: d.transactionId,
    requestId: d.requestId,
    isRead: d.isRead ?? false,
    dismissed: d.dismissed ?? false,
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : formatDateValue(d.createdAt),
    receiptId: d.receiptId,
    approvedBy: d.approvedBy,
    borrowerName: d.borrowerName,
    borrowDate: d.borrowDate,
    dueDate: d.dueDate,
    approvedAt: d.approvedAt,
  };
}

export async function submitBorrowRequest(params: {
  borrowerId: string;
  borrowerName: string;
  borrowerEmail?: string;
  membershipId?: string;
  book: BorrowerBookRecord;
}): Promise<BorrowRequest> {
  const pendingFine = await getOutstandingFineTotal(params.borrowerId);
  if (pendingFine > 0) throw new Error('Outstanding fines must be paid before borrowing.');

  const settings = await getLibrarySettings();
  const activeBorrowsSnap = await getDocs(
    query(collection(db, BORROWINGS_COLLECTION), where('borrowerId', '==', params.borrowerId))
  );
  const activeCount = activeBorrowsSnap.docs
    .map(mapTransactionDoc)
    .filter((t) => isActiveBorrowStatus(t.status) && t.transactionType !== 'report').length;

  const pendingReqSnap = await getDocs(
    query(
      collection(db, BORROW_REQUESTS_COLLECTION),
      where('borrowerId', '==', params.borrowerId),
      where('status', '==', 'pending')
    )
  );
  if (activeCount + pendingReqSnap.size >= settings.maxBooksPerBorrower) {
    throw new Error(`Borrow limit reached. You can borrow at most ${settings.maxBooksPerBorrower} book(s) at a time.`);
  }

  const bookSnap = await getDoc(doc(db, BOOKS_COLLECTION, params.book.id));
  if (!bookSnap.exists()) throw new Error('Book not found.');
  if ((bookSnap.data().availableCopies ?? 0) <= 0) throw new Error('This book is currently unavailable.');

  const dupSnap = await getDocs(
    query(
      collection(db, BORROW_REQUESTS_COLLECTION),
      where('bookId', '==', params.book.id),
      where('borrowerId', '==', params.borrowerId),
      where('status', '==', 'pending')
    )
  );
  if (!dupSnap.empty) throw new Error('You already have a pending request for this book.');

  const id = `BR${Date.now()}`;
  const record: BorrowRequest = {
    id,
    bookId: params.book.id,
    bookTitle: params.book.title,
    bookAuthor: params.book.author,
    bookCover: params.book.coverImage,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    borrowerEmail: params.borrowerEmail,
    membershipId: params.membershipId,
    status: 'pending',
    requestedAt: todayString(),
  };
  await setDoc(doc(db, BORROW_REQUESTS_COLLECTION, id), { ...record, createdAt: serverTimestamp() });
  return record;
}

export async function approveBorrowRequest(requestId: string, approvedByName?: string): Promise<BorrowerTransactionRecord> {
  const reqRef = doc(db, BORROW_REQUESTS_COLLECTION, requestId);
  const reqSnap = await getDoc(reqRef);
  if (!reqSnap.exists()) throw new Error('Borrow request not found.');
  const d = reqSnap.data()!;
  if (d.status !== 'pending') throw new Error('Request is no longer pending.');

  const bookSnap = await getDoc(doc(db, BOOKS_COLLECTION, d.bookId));
  if (!bookSnap.exists()) throw new Error('Book not found.');
  const bookData = bookSnap.data() as BorrowerBookRecord;
  const book: BorrowerBookRecord = { ...bookData, id: d.bookId };

  const settings = await getLibrarySettings();
  const dueDate = dueDateFromToday(settings.maxBorrowDays);
  const transaction = await borrowBook({ borrowerId: d.borrowerId, borrowerName: d.borrowerName, book, dueDate });

  await updateDoc(reqRef, { status: 'approved', processedAt: serverTimestamp(), transactionId: transaction.id });

  const notifId = `NOTIF-${Date.now()}-approved`;
  const receiptId = `RCP-${requestId}-${Date.now()}`;
  const approvedAt = new Date().toISOString();
  await setDoc(doc(db, NOTIFICATIONS_COLLECTION, notifId), {
    id: notifId,
    type: 'borrow_approved',
    title: 'Borrow Request Approved',
    message: `Your request to borrow "${d.bookTitle}" has been approved by the librarian.`,
    targetUserId: d.borrowerId,
    bookId: d.bookId,
    bookTitle: d.bookTitle,
    bookAuthor: d.bookAuthor ?? '',
    bookCover: d.bookCover ?? '',
    transactionId: transaction.id,
    requestId,
    isRead: false,
    createdAt: serverTimestamp(),
    receiptId,
    approvedBy: approvedByName ?? 'Librarian',
    borrowerName: d.borrowerName ?? '',
    borrowDate: transaction.borrowDate ?? todayString(),
    dueDate: transaction.dueDate ?? dueDate,
    approvedAt,
  });

  return transaction;
}

export async function rejectBorrowRequest(requestId: string, reason?: string): Promise<void> {
  const reqRef = doc(db, BORROW_REQUESTS_COLLECTION, requestId);
  const reqSnap = await getDoc(reqRef);
  if (!reqSnap.exists()) throw new Error('Borrow request not found.');
  const d = reqSnap.data()!;

  await updateDoc(reqRef, {
    status: 'rejected',
    processedAt: serverTimestamp(),
    rejectionReason: reason ?? 'Rejected by librarian',
  });

  const notifId = `NOTIF-${Date.now()}-rejected`;
  await setDoc(doc(db, NOTIFICATIONS_COLLECTION, notifId), {
    id: notifId,
    type: 'borrow_rejected',
    title: 'Borrow Request Rejected',
    message: reason
      ? `Your request to borrow "${d.bookTitle}" was rejected: ${reason}`
      : `Your request to borrow "${d.bookTitle}" was rejected by the librarian.`,
    targetUserId: d.borrowerId,
    bookId: d.bookId,
    bookTitle: d.bookTitle,
    bookAuthor: d.bookAuthor ?? '',
    bookCover: d.bookCover ?? '',
    requestId,
    isRead: false,
    createdAt: serverTimestamp(),
  });
}

export async function sendNewBookNotification(book: BorrowerBookRecord): Promise<void> {
  const usersSnap = await getDocs(
    query(collection(db, USERS_COLLECTION), where('role', '==', 'borrower'), where('verified', '==', true))
  );
  await Promise.all(
    usersSnap.docs.map((userDoc) => {
      const notifId = `NOTIF-newbook-${book.id}-${userDoc.id}`;
      return setDoc(
        doc(db, NOTIFICATIONS_COLLECTION, notifId),
        {
          id: notifId,
          type: 'new_book',
          title: 'New Book Available',
          message: `"${book.title}" by ${book.author} is now available in the library.`,
          targetUserId: userDoc.id,
          bookId: book.id,
          bookTitle: book.title,
          bookAuthor: book.author,
          bookCover: book.coverImage,
          bookGenre: book.genre,
          isRead: false,
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );
    })
  );
}

export function subscribeBorrowRequests(
  onData: (requests: BorrowRequest[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, BORROW_REQUESTS_COLLECTION), orderBy('createdAt', 'desc')),
    (snap) => onData(snap.docs.map(mapBorrowRequestDoc)),
    (e) => onError?.(e)
  );
}

export function subscribeBorrowerRequests(
  borrowerId: string,
  onData: (requests: BorrowRequest[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, BORROW_REQUESTS_COLLECTION),
      where('borrowerId', '==', borrowerId),
      orderBy('createdAt', 'desc')
    ),
    (snap) => onData(snap.docs.map(mapBorrowRequestDoc)),
    (e) => onError?.(e)
  );
}

export function subscribeLibraryNotifications(
  targetUserId: string,
  onData: (notifications: LibraryNotification[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, NOTIFICATIONS_COLLECTION),
      where('targetUserId', '==', targetUserId),
      orderBy('createdAt', 'desc')
    ),
    (snap) => onData(snap.docs.map(mapNotificationDoc)),
    (e) => onError?.(e)
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId), { isRead: true });
}

export async function dismissLibraryNotification(notificationId: string): Promise<void> {
  await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId), { isRead: true, dismissed: true });
}

export async function markAllLibraryNotificationsRead(targetUserId: string): Promise<void> {
  const snap = await getDocs(
    query(
      collection(db, NOTIFICATIONS_COLLECTION),
      where('targetUserId', '==', targetUserId),
      where('isRead', '==', false)
    )
  );
  await Promise.all(snap.docs.map((d) => updateDoc(d.ref, { isRead: true })));
}

// ── Physical Return Confirmation Flow ──────────────────────────────────────────

export async function submitReturnRequest(params: {
  transaction: BorrowerTransactionRecord;
}): Promise<BorrowerTransactionRecord> {
  const { transaction } = params;
  const transactionRef = doc(db, BORROWINGS_COLLECTION, transaction.id);

  const transactionSnap = await getDoc(transactionRef);
  if (!transactionSnap.exists()) {
    throw new Error('Transaction not found');
  }

  const existingTransaction = transactionSnap.data() as BorrowerTransactionRecord;

  if (!isActiveBorrowStatus(existingTransaction.status)) {
    throw new Error('Book is not currently borrowed');
  }

  if (existingTransaction.status === 'return_pending') {
    throw new Error('Return request already submitted, awaiting librarian confirmation');
  }

  const returnRequestedAt = todayString();
  const returnRequestedTime = timeString();

  // Update transaction to return_pending status
  await updateDoc(transactionRef, {
    status: 'return_pending',
    returnRequestedAt,
    returnRequestedTime,
    updatedAt: serverTimestamp(),
  });

  // Create updated transaction object
  const updatedTransaction: BorrowerTransactionRecord = {
    ...existingTransaction,
    status: 'return_pending',
    returnRequestedAt,
    returnRequestedTime,
  };

  // Notify librarian
  await notifyLibrarianOfReturnRequest(updatedTransaction);

  return updatedTransaction;
}

async function notifyLibrarianOfReturnRequest(transaction: BorrowerTransactionRecord): Promise<void> {
  // Get all librarian users
  const librariansSnap = await getDocs(
    query(collection(db, USERS_COLLECTION), where('role', '==', 'librarian'))
  );

  const notifId = `NOTIF-RETURN-${transaction.id}-${Date.now()}`;
  const notificationData = {
    id: notifId,
    type: 'return_request',
    title: 'Return Confirmation Required',
    message: `A borrower has submitted a return request for "${transaction.bookTitle}". Please verify if the book has been physically returned.`,
    targetUserId: '', // Will be set per librarian
    bookId: transaction.bookId,
    bookTitle: transaction.bookTitle,
    borrowerId: transaction.borrowerId,
    borrowerName: transaction.borrowerName,
    transactionId: transaction.id,
    isRead: false,
    createdAt: serverTimestamp(),
  };

  // Send notification to all librarians
  await Promise.all(
    librariansSnap.docs.map((librarianDoc) => {
      const librarianNotif = {
        ...notificationData,
        targetUserId: librarianDoc.id,
        id: `${notifId}-${librarianDoc.id}`,
      };
      return setDoc(doc(db, NOTIFICATIONS_COLLECTION, librarianNotif.id), librarianNotif);
    })
  );
}

export async function confirmReturnByLibrarian(params: {
  transactionId: string;
  condition: BookCondition;
  librarianName?: string;
}): Promise<BorrowerTransactionRecord> {
  const { transactionId, condition, librarianName } = params;

  const transactionRef = doc(db, BORROWINGS_COLLECTION, transactionId);
  let updatedTransaction: BorrowerTransactionRecord | null = null;

  // Pre-generate blockchain hash before transaction (async op)
  const returnHash = await generateBlockchainHash(`${transactionId}-return-confirmed`);

  await runTransaction(db, async (tx) => {
    // Read all documents first
    const transactionSnap = await tx.get(transactionRef);
    if (!transactionSnap.exists()) throw new Error('Transaction not found');

    const existing = transactionSnap.data() as BorrowerTransactionRecord;

    if (existing.status !== 'return_pending') {
      throw new Error('No pending return request found for this transaction');
    }

    const bookRef = doc(db, BOOKS_COLLECTION, existing.bookId);
    const bookSnap = await tx.get(bookRef);

    // Now perform all writes
    const returnedAt = todayString();
    const returnedTime = timeString();

    // Calculate late fine
    const lateDays = daysLate(existing.dueDate, returnedAt);
    const lateFine = lateDays > 0 ? lateDays * LATE_FINE_PER_DAY : 0;

    // Calculate condition fine
    const conditionFine =
      condition === 'damaged' ? DAMAGED_FINE_AMOUNT :
      condition === 'worn' ? WORN_FINE_AMOUNT : 0;

    const totalPenalty = lateFine + conditionFine;

    // Update transaction to fully returned
    tx.update(transactionRef, {
      status: 'returned',
      returnDate: returnedAt,
      returnedTime,
      returnCondition: condition,
      transactionType: 'return',
      blockchainHash: returnHash,
      penaltyAmount: totalPenalty,
      confirmedBy: librarianName ?? 'Librarian',
      confirmedAt: serverTimestamp(),
    });

    // Update book availability
    if (bookSnap.exists()) {
      const bookData = bookSnap.data() as BorrowerBookRecord;
      tx.update(bookRef, {
        availableCopies: Math.min(
          (bookData.availableCopies ?? 0) + 1,
          bookData.totalCopies ?? 1
        ),
      });
    }

    updatedTransaction = {
      ...existing,
      status: 'returned',
      returnDate: returnedAt,
      returnedTime,
      returnCondition: condition,
      transactionType: 'return',
      blockchainHash: returnHash,
      penaltyAmount: totalPenalty,
    };

    // Create fines if applicable
    if (lateFine > 0) {
      const fineId = `FINE-${existing.id}-late`;
      const fineRef = doc(db, FINES_COLLECTION, fineId);
      tx.set(fineRef, {
        id: fineId,
        borrowerId: existing.borrowerId,
        borrowerName: existing.borrowerName,
        bookId: existing.bookId,
        bookTitle: existing.bookTitle,
        amount: lateFine,
        status: 'unpaid',
        reason: `Late return for ${existing.bookTitle} (${lateDays} day${lateDays !== 1 ? 's' : ''})`,
        type: 'late_return',
        relatedTransactionId: existing.id,
        createdAt: serverTimestamp(),
      });
    }

    if (conditionFine > 0) {
      const fineId = `FINE-${existing.id}-${condition}`;
      const fineRef = doc(db, FINES_COLLECTION, fineId);
      tx.set(fineRef, {
        id: fineId,
        borrowerId: existing.borrowerId,
        borrowerName: existing.borrowerName,
        bookId: existing.bookId,
        bookTitle: existing.bookTitle,
        amount: conditionFine,
        status: 'unpaid',
        reason: `Book returned in ${condition} condition: ${existing.bookTitle}`,
        type: condition === 'damaged' ? 'damaged' : 'worn',
        relatedTransactionId: existing.id,
        createdAt: serverTimestamp(),
      });
    }
  });

  if (!updatedTransaction) {
    throw new Error('Failed to confirm return');
  }

  // Record on blockchain (outside transaction - non-blocking)
  try {
    await recordReturnOnChain({
      bookId: updatedTransaction.bookId,
      borrower: updatedTransaction.borrowerId,
      timestamp: Date.now(),
      txId: transactionId,
    });
  } catch {
    // Non-blocking: continue even if blockchain fails
  }

  // Notify borrower of successful return confirmation
  await notifyBorrowerOfReturnConfirmation(updatedTransaction, librarianName);

  // Notify next reservation if any
  await notifyNextReservation(updatedTransaction.bookId).catch(() => {});

  return updatedTransaction;
}

async function notifyBorrowerOfReturnConfirmation(
  transaction: BorrowerTransactionRecord,
  librarianName?: string
): Promise<void> {
  const notifId = `NOTIF-RETURN-CONFIRMED-${transaction.id}-${Date.now()}`;

  await setDoc(doc(db, NOTIFICATIONS_COLLECTION, notifId), {
    id: notifId,
    type: 'return_confirmed',
    title: 'Book Return Confirmed',
    message: `Your book return for "${transaction.bookTitle}" has been successfully confirmed by ${librarianName ?? 'the Librarian'}. Thank you for returning the book.`,
    targetUserId: transaction.borrowerId,
    bookId: transaction.bookId,
    bookTitle: transaction.bookTitle,
    transactionId: transaction.id,
    isRead: false,
    createdAt: serverTimestamp(),
    showBorrowAnotherButton: true,
  });
}

export function getPendingReturnRequests(
  onData: (transactions: BorrowerTransactionRecord[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, BORROWINGS_COLLECTION),
      where('status', '==', 'return_pending')
    ),
    (snap) => {
      const transactions = snap.docs.map(mapTransactionDoc);
      // Sort client-side to avoid Firestore composite index requirement
      transactions.sort((a, b) => {
        const dateA = a.returnRequestedAt || a.borrowDate || '';
        const dateB = b.returnRequestedAt || b.borrowDate || '';
        return dateB.localeCompare(dateA);
      });
      onData(transactions);
    },
    (e) => onError?.(e)
  );
}
