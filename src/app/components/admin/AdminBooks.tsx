import { useState, useMemo } from 'react';
import { Search, BookOpen, Hash, ChevronDown, ChevronUp, AlertCircle, Download } from 'lucide-react';
import type { BorrowerBookRecord, BorrowerTransactionRecord } from '../../utils/borrowerFirestore';

interface Props {
  books: BorrowerBookRecord[];
  transactions: BorrowerTransactionRecord[];
}

type SortField = 'title' | 'author' | 'genre' | 'isbn' | 'copies';
type SortDir = 'asc' | 'desc';

export default function AdminBooks({ books, transactions }: Props) {
  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('title');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  const genres = useMemo(() => {
    const g = new Set(books.map((b) => b.genre || 'Unknown'));
    return ['all', ...Array.from(g).sort()];
  }, [books]);

  const bookHashMap = useMemo(() => {
    const map: Record<string, string> = {};
    transactions.forEach((t) => {
      if (t.blockchainHash && t.bookId) map[t.bookId] = t.blockchainHash;
    });
    return map;
  }, [transactions]);

  const borrowCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    transactions.forEach((t) => {
      if (t.transactionType === 'borrow') map[t.bookId] = (map[t.bookId] || 0) + 1;
    });
    return map;
  }, [transactions]);

  const duplicates = useMemo(() => {
    const isbnCount: Record<string, number> = {};
    books.forEach((b) => { if (b.isbn) isbnCount[b.isbn] = (isbnCount[b.isbn] || 0) + 1; });
    return new Set(Object.entries(isbnCount).filter(([, c]) => c > 1).map(([isbn]) => isbn));
  }, [books]);

  const filtered = useMemo(() => {
    let list = [...books];
    if (genreFilter !== 'all') list = list.filter((b) => b.genre === genreFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          (b.isbn || '').toLowerCase().includes(q) ||
          (b.genre || '').toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortField === 'author') cmp = a.author.localeCompare(b.author);
      else if (sortField === 'genre') cmp = (a.genre || '').localeCompare(b.genre || '');
      else if (sortField === 'isbn') cmp = (a.isbn || '').localeCompare(b.isbn || '');
      else if (sortField === 'copies') cmp = a.totalCopies - b.totalCopies;
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [books, genreFilter, search, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('asc'); }
    setPage(1);
  };

  const exportCSV = () => {
    const rows = [
      ['Title', 'Author', 'Genre', 'ISBN', 'Published Year', 'Total Copies', 'Available Copies', 'Times Borrowed', 'Blockchain Hash'],
      ...filtered.map((b) => [
        b.title, b.author, b.genre || '', b.isbn || '',
        String(b.publishedYear), String(b.totalCopies), String(b.availableCopies),
        String(borrowCountMap[b.id] || 0), bookHashMap[b.id] || '',
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `books-metadata-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ field }: { field: SortField }) =>
    sortField === field ? (
      sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
    ) : null;

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search books by title, author, ISBN, genre…"
            className="w-full rounded-2xl border border-white/10 bg-[#060b18] py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/10"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={genreFilter}
            onChange={(e) => { setGenreFilter(e.target.value); setPage(1); }}
            className="rounded-2xl border border-white/10 bg-[#060b18] px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400/60"
          >
            {genres.map((g) => (
              <option key={g} value={g}>{g === 'all' ? 'All Genres' : g}</option>
            ))}
          </select>
          <button
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/[0.06]"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Books', value: books.length, color: 'text-sky-400' },
          { label: 'With Blockchain Hash', value: Object.keys(bookHashMap).length, color: 'text-emerald-400' },
          { label: 'Duplicate ISBNs', value: duplicates.size, color: duplicates.size > 0 ? 'text-orange-400' : 'text-slate-500' },
          { label: 'Out of Stock', value: books.filter((b) => b.availableCopies === 0).length, color: 'text-red-400' },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-all duration-300 hover:scale-105 hover:border-white/25 hover:shadow-lg hover:shadow-white/5">
            <div className="text-sm text-slate-500">{s.label}</div>
            <div className={`mt-1 text-2xl font-bold ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="text-sm text-slate-500">{filtered.length} books · Page {page} of {totalPages}</div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[900px] text-base">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.02]">
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('title')}>
                <div className="flex items-center gap-1">Title <SortIcon field="title" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('author')}>
                <div className="flex items-center gap-1">Author <SortIcon field="author" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('genre')}>
                <div className="flex items-center gap-1">Genre <SortIcon field="genre" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('isbn')}>
                <div className="flex items-center gap-1">ISBN <SortIcon field="isbn" /></div>
              </th>
              <th className="cursor-pointer px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400 hover:text-white" onClick={() => handleSort('copies')}>
                <div className="flex items-center gap-1">Copies <SortIcon field="copies" /></div>
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Borrows</th>
              <th className="px-4 py-3 text-left text-sm font-semibold uppercase tracking-wider text-slate-400">Blockchain</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {paginated.length === 0 && (
              <tr><td colSpan={7} className="py-12 text-center text-base text-slate-500">No books found.</td></tr>
            )}
            {paginated.map((book) => {
              const hash = bookHashMap[book.id];
              const borrows = borrowCountMap[book.id] || 0;
              const isDuplicate = duplicates.has(book.isbn || '');
              const isLow = book.availableCopies === 0;
              return (
                <tr key={book.id} className="transition hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {book.coverImage ? (
                        <img src={book.coverImage} alt="" className="h-10 w-7 rounded-lg object-cover" />
                      ) : (
                        <div className="flex h-10 w-7 items-center justify-center rounded-lg bg-white/5">
                          <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                        </div>
                      )}
                      <div>
                        <div className="max-w-[180px] truncate text-base font-medium text-white">{book.title}</div>
                        <div className="text-sm text-slate-500">{book.publishedYear}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-base text-slate-300">{book.author}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-sm text-slate-300">
                      {book.genre || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm text-slate-400">{book.isbn || '—'}</span>
                      {isDuplicate && (
                        <span title="Duplicate ISBN detected">
                          <AlertCircle className="h-3.5 w-3.5 text-orange-400" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-sm text-white">{book.availableCopies}/{book.totalCopies}</div>
                    {isLow && <div className="text-[10px] font-semibold text-red-400">Out of stock</div>}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-400">{borrows}</td>
                  <td className="px-4 py-3">
                    {hash ? (
                      <div className="flex items-center gap-1">
                        <Hash className="h-3 w-3 text-sky-400 shrink-0" />
                        <span className="font-mono text-[10px] text-slate-400">{hash.slice(0, 14)}…</span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-600">No hash</span>
                    )}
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
          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            const start = Math.max(1, Math.min(page - 2, totalPages - 4));
            const pg = start + i;
            return (
              <button key={pg} onClick={() => setPage(pg)} className={`rounded-xl border px-3 py-1.5 text-sm transition ${pg === page ? 'border-sky-400/40 bg-sky-400/10 text-sky-300' : 'border-white/10 text-slate-400 hover:text-white'}`}>{pg}</button>
            );
          })}
          <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="rounded-xl border border-white/10 px-3 py-1.5 text-sm text-slate-400 hover:text-white disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
}
