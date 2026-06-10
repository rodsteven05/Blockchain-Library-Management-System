import { useEffect, useMemo, useState } from 'react';
import { Search, AlertCircle, Loader2 } from 'lucide-react';
import { lookupBookByIsbn, type BookLookupResult } from '../utils/bookApiService';

type Props = {
  onDetected: (isbn: string, result: BookLookupResult | null) => void;
  isActive?: boolean;
};

export default function BookScanner({ onDetected, isActive = false }: Props) {
  const [isbn, setIsbn] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BookLookupResult | null>(null);

  const normalizedIsbn = useMemo(() => isbn.trim(), [isbn]);

  useEffect(() => {
    if (!isActive) {
      setIsbn('');
      setError('');
      setLoading(false);
      setResult(null);
      return;
    }

    setError('');
    setLoading(false);
    setResult(null);
  }, [isActive]);

  const handleFetchDetails = async () => {
    const value = normalizedIsbn;

    if (!value) {
      setError('ISBN is required.');
      return;
    }

    setError('');
    setLoading(true);
    setResult(null);

    try {
      const book = await lookupBookByIsbn(value);
      if (!book) {
        setError('No book details were found for this ISBN. You can continue with manual input.');
        onDetected(value, null);
        return;
      }

      setResult(book);
      onDetected(book.isbn, book);
    } catch {
      setError('Unable to fetch book details. Please try again or continue with manual input.');
      onDetected(value, null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full rounded-lg bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Scan Book</h3>
          <p className="text-xs text-gray-500">Enter an ISBN to fetch book details automatically</p>
        </div>
        {loading && <span className="text-xs text-blue-600">Fetching details...</span>}
      </div>

      <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
        <label className="mb-2 block text-sm font-medium text-gray-700">ISBN</label>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="978-0-000000-00-0"
          value={isbn}
          onChange={(e) => setIsbn(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleFetchDetails();
            }
          }}
          className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-base outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />

        <button
          type="button"
          onClick={() => void handleFetchDetails()}
          disabled={loading}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Fetch Book Details
        </button>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="mt-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <p className="font-medium">Book details found</p>
            <p className="mt-1">
              {result.title}
              {result.author ? ` • ${result.author}` : ''}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
