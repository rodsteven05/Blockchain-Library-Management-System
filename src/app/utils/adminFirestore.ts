import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  serverTimestamp,
  Timestamp,
  DocumentData,
  QueryDocumentSnapshot,
  onSnapshot,
  orderBy,
  limit,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { FineRecord } from './borrowerFirestore';
import type { ReservationRecord } from './borrowerFirestore';

const ADMIN_NOTIFICATIONS_COLLECTION = 'admin_notifications';
const AUDIT_LOGS_COLLECTION = 'audit_logs';
const VIOLATIONS_COLLECTION = 'violations';
const USERS_COLLECTION = 'users';
const FINES_COLLECTION = 'fines';
const RESERVATIONS_COLLECTION = 'reservations';

export type AdminNotifType =
  | 'book_added'
  | 'violation_limit'
  | 'overdue'
  | 'damage_report'
  | 'lost_report'
  | 'suspicious'
  | 'inventory_shortage'
  | 'new_librarian'
  | 'deactivation'
  | 'general';

export interface AdminNotification {
  id: string;
  type: AdminNotifType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  metadata?: Record<string, string>;
}

export type AuditActionType =
  | 'borrow'
  | 'return'
  | 'login'
  | 'logout'
  | 'book_added'
  | 'book_edited'
  | 'book_deleted'
  | 'user_approved'
  | 'user_deactivated'
  | 'user_reactivated'
  | 'fine_paid'
  | 'reservation'
  | 'report'
  | 'violation'
  | 'admin_action';

export interface AuditLog {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  action: string;
  actionType: AuditActionType;
  resourceId?: string;
  resourceName?: string;
  timestamp: string;
  blockchainHash?: string;
  blockchainVerified?: boolean;
  details?: string;
}

export interface UserViolation {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  violationType: 'lost' | 'damaged';
  timestamp: string;
  adminNote?: string;
}

function fmtTS(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value as string | number);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapNotifDoc(d: QueryDocumentSnapshot<DocumentData>): AdminNotification {
  const data = d.data();
  return {
    id: d.id,
    type: (data.type ?? 'general') as AdminNotifType,
    title: data.title ?? '',
    message: data.message ?? '',
    isRead: data.isRead ?? false,
    createdAt: fmtTS(data.createdAt),
    metadata: data.metadata ?? {},
  };
}

function mapAuditDoc(d: QueryDocumentSnapshot<DocumentData>): AuditLog {
  const data = d.data();
  return {
    id: d.id,
    userId: data.userId ?? '',
    userEmail: data.userEmail ?? '',
    userName: data.userName ?? '',
    userRole: data.userRole ?? '',
    action: data.action ?? '',
    actionType: (data.actionType ?? 'admin_action') as AuditActionType,
    resourceId: data.resourceId,
    resourceName: data.resourceName,
    timestamp: fmtTS(data.createdAt),
    blockchainHash: data.blockchainHash,
    blockchainVerified: data.blockchainVerified ?? false,
    details: data.details,
  };
}

function mapViolationDoc(d: QueryDocumentSnapshot<DocumentData>): UserViolation {
  const data = d.data();
  return {
    id: d.id,
    userId: data.userId ?? '',
    userName: data.userName ?? '',
    userEmail: data.userEmail ?? '',
    bookId: data.bookId ?? '',
    bookTitle: data.bookTitle ?? '',
    violationType: (data.violationType ?? 'lost') as 'lost' | 'damaged',
    timestamp: fmtTS(data.createdAt),
    adminNote: data.adminNote,
  };
}

// ── Admin Notifications ──────────────────────────────────────────────────────

export function subscribeAdminNotifications(
  onData: (notifications: AdminNotification[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, ADMIN_NOTIFICATIONS_COLLECTION), orderBy('createdAt', 'desc'), limit(60)),
    (snap) => onData(snap.docs.map(mapNotifDoc)),
    (e) => onError?.(e)
  );
}

export async function addAdminNotification(
  notification: Omit<AdminNotification, 'id' | 'createdAt' | 'isRead'>
): Promise<void> {
  await addDoc(collection(db, ADMIN_NOTIFICATIONS_COLLECTION), {
    ...notification,
    isRead: false,
    createdAt: serverTimestamp(),
  });
}

export async function markAdminNotificationRead(notificationId: string): Promise<void> {
  await updateDoc(doc(db, ADMIN_NOTIFICATIONS_COLLECTION, notificationId), { isRead: true });
}

export async function markAllAdminNotificationsRead(): Promise<void> {
  const snap = await getDocs(
    query(collection(db, ADMIN_NOTIFICATIONS_COLLECTION), where('isRead', '==', false))
  );
  await Promise.all(snap.docs.map((d) => updateDoc(d.ref, { isRead: true })));
}

// ── Audit Logs ───────────────────────────────────────────────────────────────

export function subscribeAuditLogs(
  onData: (logs: AuditLog[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, AUDIT_LOGS_COLLECTION), orderBy('createdAt', 'desc'), limit(300)),
    (snap) => onData(snap.docs.map(mapAuditDoc)),
    (e) => onError?.(e)
  );
}

export async function createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
  await addDoc(collection(db, AUDIT_LOGS_COLLECTION), {
    ...log,
    createdAt: serverTimestamp(),
  });
}

export async function logAdminAction(params: {
  adminId: string;
  adminName: string;
  adminEmail?: string;
  action: string;
  actionType: AuditActionType;
  resourceId?: string;
  resourceName?: string;
  blockchainHash?: string;
  details?: string;
}): Promise<void> {
  await createAuditLog({
    userId: params.adminId,
    userEmail: params.adminEmail ?? '',
    userName: params.adminName,
    userRole: 'admin',
    action: params.action,
    actionType: params.actionType,
    resourceId: params.resourceId,
    resourceName: params.resourceName,
    blockchainHash: params.blockchainHash,
    details: params.details,
  });
}

// ── Violations ───────────────────────────────────────────────────────────────

export function subscribeViolations(
  onData: (violations: UserViolation[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, VIOLATIONS_COLLECTION), orderBy('createdAt', 'desc')),
    (snap) => onData(snap.docs.map(mapViolationDoc)),
    (e) => onError?.(e)
  );
}

export async function addViolation(params: {
  userId: string;
  userName: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  violationType: 'lost' | 'damaged';
  adminNote?: string;
}): Promise<number> {
  await addDoc(collection(db, VIOLATIONS_COLLECTION), {
    ...params,
    createdAt: serverTimestamp(),
  });

  const snap = await getDocs(
    query(collection(db, VIOLATIONS_COLLECTION), where('userId', '==', params.userId))
  );
  const count = snap.size;

  await updateDoc(doc(db, USERS_COLLECTION, params.userId), {
    violationCount: count,
    isViolationFlagged: count >= 3,
  });

  if (count >= 3) {
    await addAdminNotification({
      type: 'violation_limit',
      title: 'User Reached 3 Violations',
      message: `${params.userName} (${params.userEmail}) has reached ${count} violation(s). Consider deactivating their account.`,
      metadata: {
        userId: params.userId,
        userName: params.userName,
        userEmail: params.userEmail,
        violationCount: String(count),
      },
    });
  }

  return count;
}

// ── User Management (Admin) ──────────────────────────────────────────────────

export async function updateUserStatusAdmin(params: {
  userId: string;
  status: 'approved' | 'suspended';
  adminId: string;
  adminName: string;
  targetUserName: string;
}): Promise<void> {
  await updateDoc(doc(db, USERS_COLLECTION, params.userId), {
    status: params.status,
    ...(params.status === 'suspended'
      ? { deactivatedBy: params.adminId, deactivatedAt: serverTimestamp() }
      : { reactivatedAt: serverTimestamp(), deactivatedBy: null }),
  });

  await createAuditLog({
    userId: params.adminId,
    userEmail: '',
    userName: params.adminName,
    userRole: 'admin',
    action: `${params.status === 'suspended' ? 'Deactivated' : 'Reactivated'} account for ${params.targetUserName}`,
    actionType: params.status === 'suspended' ? 'user_deactivated' : 'user_reactivated',
    resourceId: params.userId,
    resourceName: params.targetUserName,
  });

  if (params.status === 'suspended') {
    await addAdminNotification({
      type: 'deactivation',
      title: 'User Account Deactivated',
      message: `Admin deactivated account for ${params.targetUserName}.`,
      metadata: { userId: params.userId, userName: params.targetUserName },
    });
  }
}

// ── All Fines (Admin view) ───────────────────────────────────────────────────

export function subscribeAllFinesAdmin(
  onData: (fines: FineRecord[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, FINES_COLLECTION), orderBy('createdAt', 'desc')),
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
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
      ),
    (e) => onError?.(e)
  );
}

// ── All Reservations (Admin view) ────────────────────────────────────────────

export function subscribeAllReservationsAdmin(
  onData: (reservations: ReservationRecord[]) => void,
  onError?: (e: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, RESERVATIONS_COLLECTION), orderBy('createdAt', 'desc')),
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            bookId: data.bookId ?? '',
            bookTitle: data.bookTitle ?? '',
            borrowerId: data.borrowerId ?? '',
            borrowerName: data.borrowerName ?? '',
            status: (data.status ?? 'active') as ReservationRecord['status'],
            createdAt: fmtTS(data.createdAt),
            notifiedAt: data.notifiedAt ? fmtTS(data.notifiedAt) : undefined,
            coverImage: data.coverImage,
          };
        })
      ),
    (e) => onError?.(e)
  );
}
