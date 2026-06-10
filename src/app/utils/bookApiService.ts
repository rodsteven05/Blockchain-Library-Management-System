import type { Book } from './mockData';

export interface BookLookupResult {
  title: string;
  author: string;
  genre: string;
  isbn: string;
  publishedYear: number;
  coverImage: string;
  raw?: unknown;
}

const DEFAULT_COVER_IMAGE = 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=600';
const GOOGLE_BOOKS_API_KEY = (import.meta as any).env?.VITE_GOOGLE_BOOKS_API_KEY ?? '';

export function normalizeIsbn(isbn: string) {
  return isbn.replace(/[^0-9Xx]/g, '').trim();
}

function pickBestThumbnail(imageLinks?: { thumbnail?: string; smallThumbnail?: string }) {
  // image handling: prefer thumbnail, fallback to small thumbnail, then default
  const raw = imageLinks?.thumbnail || imageLinks?.smallThumbnail || '';
  // upgrade http → https so covers load on HTTPS pages without mixed-content blocking
  return raw ? raw.replace(/^http:/, 'https:') : DEFAULT_COVER_IMAGE;
}

function parsePublishedYear(publishedDate?: string) {
  if (!publishedDate) return new Date().getFullYear();
  const match = publishedDate.match(/^\d{4}/);
  return match ? Number(match[0]) : new Date().getFullYear();
}

function joinAuthors(authors?: string[]) {
  if (!authors || authors.length === 0) return 'Unknown Author';
  return authors.join(', ');
}

function joinCategories(categories?: string[]) {
  if (!categories || categories.length === 0) return 'General';
  return categories[0];
}

function normalizeGoogleBooksItem(item: any, isbn: string): BookLookupResult {
  const volumeInfo = item?.volumeInfo ?? {};
  return {
    title: volumeInfo.title?.trim() || 'Untitled Book',
    author: joinAuthors(volumeInfo.authors),
    genre: joinCategories(volumeInfo.categories),
    isbn,
    publishedYear: parsePublishedYear(volumeInfo.publishedDate),
    coverImage: pickBestThumbnail(volumeInfo.imageLinks),
    raw: item,
  };
}

function normalizeOpenLibraryDoc(doc: any, isbn: string): BookLookupResult {
  return {
    title: doc?.title?.trim() || 'Untitled Book',
    author: joinAuthors(doc?.author_name),
    genre: joinCategories(doc?.subject),
    isbn,
    publishedYear: parsePublishedYear(doc?.first_publish_year ? String(doc.first_publish_year) : undefined),
    coverImage: doc?.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
      : DEFAULT_COVER_IMAGE,
    raw: doc,
  };
}

function normalizeOpenLibraryEdition(edition: any, isbn: string): BookLookupResult {
  const authors: string[] = (edition?.authors ?? []).map((a: any) => a?.name ?? '').filter(Boolean);
  const subjects: string[] = (edition?.subjects ?? []).map((s: any) => (typeof s === 'string' ? s : s?.name ?? '')).filter(Boolean);
  const coverId = edition?.cover?.large || edition?.cover?.medium || edition?.cover?.small || '';
  return {
    title: edition?.title?.trim() || 'Untitled Book',
    author: authors.length ? authors.join(', ') : 'Unknown Author',
    genre: subjects.length ? subjects[0] : 'General',
    isbn,
    publishedYear: parsePublishedYear(edition?.publish_date),
    coverImage: coverId || DEFAULT_COVER_IMAGE,
    raw: edition,
  };
}

export async function lookupBookByIsbn(isbnInput: string): Promise<BookLookupResult | null> {
  const isbn = normalizeIsbn(isbnInput);
  if (!isbn) return null;

  let anyNetworkOk = false;

  try {
    // 1st: Open Library search — free, no key, no rate limits; covers most traditionally published books
    const olSearchRes = await fetch(`https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn)}&limit=1`);
    anyNetworkOk = true;
    if (olSearchRes.ok) {
      const olSearchData = await olSearchRes.json();
      const doc = olSearchData?.docs?.[0];
      if (doc) return normalizeOpenLibraryDoc(doc, isbn);
    }
  } catch {
    // fall through
  }

  try {
    // 2nd: Open Library Edition API — different index, covers editions not in the search endpoint
    const editionRes = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&jscmd=data&format=json`);
    anyNetworkOk = true;
    if (editionRes.ok) {
      const editionData = await editionRes.json();
      const edition = editionData[`ISBN:${isbn}`];
      if (edition) return normalizeOpenLibraryEdition(edition, isbn);
    }
  } catch {
    // fall through
  }

  try {
    // 3rd: CrossRef — free, no key, covers academic and published works
    const crossRefRes = await fetch(`https://api.crossref.org/works?filter=isbn:${encodeURIComponent(isbn)}&rows=1&select=title,author,subject,published`);
    anyNetworkOk = true;
    if (crossRefRes.ok) {
      const crossRefData = await crossRefRes.json();
      const item = crossRefData?.message?.items?.[0];
      if (item) {
        const authors: string[] = (item.author ?? []).map((a: any) => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean);
        const year = item?.published?.['date-parts']?.[0]?.[0];
        return {
          title: Array.isArray(item.title) ? item.title[0] : (item.title ?? 'Untitled Book'),
          author: authors.length ? authors.join(', ') : 'Unknown Author',
          genre: Array.isArray(item.subject) && item.subject.length ? item.subject[0] : 'General',
          isbn,
          publishedYear: typeof year === 'number' ? year : new Date().getFullYear(),
          coverImage: DEFAULT_COVER_IMAGE,
          raw: item,
        };
      }
    }
  } catch {
    // fall through
  }

  try {
    // 4th: Google Books — best coverage for modern/KDP books; uses optional API key to avoid rate limits
    const keyParam = GOOGLE_BOOKS_API_KEY ? `&key=${GOOGLE_BOOKS_API_KEY}` : '';
    const googleRes = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}${keyParam}`);
    anyNetworkOk = true;
    if (googleRes.ok) {
      const googleData = await googleRes.json();
      const item = googleData?.items?.[0];
      if (item) return normalizeGoogleBooksItem(item, isbn);
    }
  } catch {
    if (!anyNetworkOk) throw new Error('NETWORK_ERROR');
  }

  return null;
}

export function toBookDraft(result: BookLookupResult): Partial<Book> {
  return {
    title: result.title,
    author: result.author,
    genre: result.genre,
    isbn: result.isbn,
    publishedYear: result.publishedYear,
    coverImage: result.coverImage,
  };
}
