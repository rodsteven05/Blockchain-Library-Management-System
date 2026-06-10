// SHA-256 blockchain hash generation (Web Crypto API with fallback)
export async function generateBlockchainHash(data: string): Promise<string> {
  // Check if Web Crypto API is available (requires secure context like HTTPS)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return '0x' + hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback for non-secure contexts
  return _syncHash(data);
}

// Synchronous fallback for non-secure contexts or when Web Crypto API is unavailable
function _syncHash(data: string): string {
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `0x${Math.abs(hash).toString(16).padStart(16, '0')}mock`;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  genre: string;
  isbn: string;
  publishedYear: number;
  totalCopies: number;
  availableCopies: number;
  coverImage: string;
  description?: string;
}

export interface Borrower {
  id: string;
  name: string;
  email: string;
  membershipId: string;
  joinDate: string;
  role: 'librarian' | 'borrower';
}

export interface Transaction {
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  borrowDate: string;
  borrowTime: string;
  dueDate: string;
  returnDate?: string;
  returnCondition?: 'good' | 'worn' | 'damaged';
  status: 'borrowed' | 'returned' | 'overdue' | 'pending' | 'lost' | 'damaged' | 'return_pending';
  blockchainHash: string;
  transactionType: 'borrow' | 'return' | 'report';
  penaltyAmount?: number;
  issueType?: 'lost' | 'damaged';
}

export const mockBooks: Book[] = [
  {
    id: 'B001',
    title: 'Introduction to Blockchain Technology',
    author: 'Sarah Johnson',
    genre: 'Technology',
    isbn: '978-0-123456-78-9',
    publishedYear: 2023,
    totalCopies: 5,
    availableCopies: 3,
    coverImage: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=400'
  },
  {
    id: 'B002',
    title: 'Modern Web Development',
    author: 'Michael Chen',
    genre: 'Programming',
    isbn: '978-0-234567-89-0',
    publishedYear: 2024,
    totalCopies: 8,
    availableCopies: 5,
    coverImage: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=400'
  },
  {
    id: 'B003',
    title: 'Data Science Fundamentals',
    author: 'Emily Rodriguez',
    genre: 'Science',
    isbn: '978-0-345678-90-1',
    publishedYear: 2023,
    totalCopies: 6,
    availableCopies: 2,
    coverImage: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=400'
  },
  {
    id: 'B004',
    title: 'The Art of Algorithm Design',
    author: 'David Kumar',
    genre: 'Computer Science',
    isbn: '978-0-456789-01-2',
    publishedYear: 2022,
    totalCopies: 4,
    availableCopies: 4,
    coverImage: 'https://images.unsplash.com/photo-1516116216624-53e697fedbea?w=400'
  },
  {
    id: 'B005',
    title: 'Digital Privacy and Security',
    author: 'Lisa Anderson',
    genre: 'Technology',
    isbn: '978-0-567890-12-3',
    publishedYear: 2024,
    totalCopies: 7,
    availableCopies: 0,
    coverImage: 'https://images.unsplash.com/photo-1563986768494-4dee2763ff3f?w=400'
  },
  {
    id: 'B006',
    title: 'Machine Learning Essentials',
    author: 'Robert Taylor',
    genre: 'Artificial Intelligence',
    isbn: '978-0-678901-23-4',
    publishedYear: 2023,
    totalCopies: 10,
    availableCopies: 7,
    coverImage: 'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=400'
  },
  {
    id: 'B007',
    title: 'Cloud Computing Architecture',
    author: 'Jennifer Lee',
    genre: 'Technology',
    isbn: '978-0-789012-34-5',
    publishedYear: 2024,
    totalCopies: 5,
    availableCopies: 3,
    coverImage: 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=400'
  },
  {
    id: 'B008',
    title: 'UX Design Principles',
    author: 'Amanda White',
    genre: 'Design',
    isbn: '978-0-890123-45-6',
    publishedYear: 2023,
    totalCopies: 6,
    availableCopies: 4,
    coverImage: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400'
  }
];

export const mockBorrowers: Borrower[] = [
  {
    id: 'U001',
    name: 'John Smith',
    email: 'john.smith@email.com',
    membershipId: 'MEM2024001',
    joinDate: '2024-01-15',
    role: 'borrower'
  },
  {
    id: 'U002',
    name: 'Emma Wilson',
    email: 'emma.wilson@email.com',
    membershipId: 'MEM2024002',
    joinDate: '2024-02-20',
    role: 'borrower'
  },
  {
    id: 'U003',
    name: 'James Brown',
    email: 'james.brown@email.com',
    membershipId: 'MEM2023045',
    joinDate: '2023-11-10',
    role: 'borrower'
  },
  {
    id: 'ADMIN',
    name: 'Sarah Librarian',
    email: 'librarian@library.com',
    membershipId: 'LIB001',
    joinDate: '2020-01-01',
    role: 'librarian'
  }
];

export const mockTransactions: Transaction[] = [
  {
    id: 'T001',
    bookId: 'B001',
    bookTitle: 'Introduction to Blockchain Technology',
    borrowerId: 'U001',
    borrowerName: 'John Smith',
    borrowDate: '2026-03-10',
    borrowTime: '09:15 AM',
    dueDate: '2026-03-24',
    status: 'borrowed',
    blockchainHash: '0xa3f5b8c9d2e1f7a4b6c8d9e0f1a2b3c4',
    transactionType: 'borrow'
  },
  {
    id: 'T002',
    bookId: 'B002',
    bookTitle: 'Modern Web Development',
    borrowerId: 'U002',
    borrowerName: 'Emma Wilson',
    borrowDate: '2026-03-05',
    borrowTime: '10:30 AM',
    dueDate: '2026-03-19',
    returnDate: '2026-03-18',
    status: 'returned',
    blockchainHash: '0xb4e6a9d0c3f2e8b5a7c9d0e1f2a3b4c5',
    transactionType: 'return'
  },
  {
    id: 'T003',
    bookId: 'B003',
    bookTitle: 'Data Science Fundamentals',
    borrowerId: 'U001',
    borrowerName: 'John Smith',
    borrowDate: '2026-03-08',
    borrowTime: '01:45 PM',
    dueDate: '2026-03-22',
    status: 'borrowed',
    blockchainHash: '0xc5d7b0e1a4f3d9c6b8d0e1f2a3b4c5d6',
    transactionType: 'borrow'
  },
  {
    id: 'T004',
    bookId: 'B005',
    bookTitle: 'Digital Privacy and Security',
    borrowerId: 'U003',
    borrowerName: 'James Brown',
    borrowDate: '2026-02-28',
    borrowTime: '11:05 AM',
    dueDate: '2026-03-14',
    status: 'overdue',
    blockchainHash: '0xd6e8c1f2b5a4e0d7c9e1f2a3b4c5d6e7',
    transactionType: 'borrow'
  },
  {
    id: 'T005',
    bookId: 'B003',
    bookTitle: 'Data Science Fundamentals',
    borrowerId: 'U002',
    borrowerName: 'Emma Wilson',
    borrowDate: '2026-03-15',
    borrowTime: '02:20 PM',
    dueDate: '2026-03-29',
    status: 'borrowed',
    blockchainHash: '0xe7f9d2a3c6b5f1e8d0f2a3b4c5d6e7f8',
    transactionType: 'borrow'
  }
];

export function createBorrowTransaction(params: {
  bookId: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  borrowDate: string;
  borrowTime: string;
  dueDate: string;
}): Transaction {
  const id = `T${Date.now()}`;
  return {
    id,
    bookId: params.bookId,
    bookTitle: params.bookTitle,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    borrowDate: params.borrowDate,
    borrowTime: params.borrowTime,
    dueDate: params.dueDate,
    status: 'borrowed',
    blockchainHash: _syncHash(`${id}-${params.bookId}-${params.borrowerId}-borrow`),
    transactionType: 'borrow',
  };
}

export function createReturnTransaction(params: {
  bookId: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  borrowDate: string;
  borrowTime: string;
  dueDate: string;
  returnDate: string;
}): Transaction {
  const id = `T${Date.now()}`;
  return {
    id,
    bookId: params.bookId,
    bookTitle: params.bookTitle,
    borrowerId: params.borrowerId,
    borrowerName: params.borrowerName,
    borrowDate: params.borrowDate,
    borrowTime: params.borrowTime,
    dueDate: params.dueDate,
    returnDate: params.returnDate,
    status: 'returned',
    blockchainHash: _syncHash(`${id}-${params.bookId}-${params.borrowerId}-return`),
    transactionType: 'return',
  };
}
