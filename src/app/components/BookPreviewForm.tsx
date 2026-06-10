import { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronRight,
  ImageOff,
  Loader2,
  Save,
  Shield,
  Tag,
  User,
  X,
  Building2,
  LibraryBig,
  Boxes,
  BadgeInfo,
} from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import type { Book } from '../utils/mockData';
import type { BookLookupResult } from '../utils/bookApiService';

type BookPreviewFormProps = {
  open: boolean;
  loading?: boolean;
  initialBook: Partial<Book> | BookLookupResult | null;
  onConfirm: (book: Partial<Book>) => Promise<void>;
  onCancel: () => void;
};

const DEFAULT_COPIES = 1;
const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=800';

const BookPreviewForm = ({
  open,
  loading = false,
  initialBook,
  onConfirm,
  onCancel,
}: BookPreviewFormProps) => {
  const [form, setForm] = useState<Partial<Book>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    if (!open) return;

    setForm({
      title: initialBook?.title ?? '',
      author: initialBook?.author ?? '',
      genre: initialBook?.genre ?? '',
      isbn: initialBook?.isbn ?? '',
      publishedYear: initialBook?.publishedYear ?? new Date().getFullYear(),
      totalCopies: (initialBook as Book)?.totalCopies ?? DEFAULT_COPIES,
      availableCopies: (initialBook as Book)?.availableCopies ?? DEFAULT_COPIES,
      coverImage: initialBook?.coverImage ?? '',
    });
  }, [open, initialBook]);

  const handleChange = (field: keyof Book, value: string) => {
    setForm((prev) => ({
      ...prev,
      [field]:
        field === 'publishedYear' ||
        field === 'totalCopies' ||
        field === 'availableCopies'
          ? value === ''
            ? undefined
            : Number(value)
          : value,
    }));
  };

  const handleCoverUpload = (file: File | null) => {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setForm((prev) => ({ ...prev, coverImage: result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowConfirmModal(true);
  };

  const handleConfirmAdd = async () => {
    setShowConfirmModal(false);

    await onConfirm({
      title: (form.title || '').trim(),
      author: (form.author || '').trim(),
      genre: (form.genre || '').trim(),
      isbn: (form.isbn || '').trim(),
      publishedYear: Number(form.publishedYear || new Date().getFullYear()),
      totalCopies: Number(form.totalCopies || DEFAULT_COPIES),
      availableCopies: Number(form.availableCopies || form.totalCopies || DEFAULT_COPIES),
      coverImage: (form.coverImage || '').trim(),
    });

    onCancel();
  };

  const totalCopies = Number(form.totalCopies || DEFAULT_COPIES);
  const availableCopies = Number(form.availableCopies || totalCopies);
  const borrowedCopies = Math.max(totalCopies - availableCopies, 0);
  const stockState =
    availableCopies > 3
      ? { label: 'In Stock', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : availableCopies > 0
        ? { label: 'Low Stock', className: 'bg-amber-50 text-amber-700 border-amber-200' }
        : { label: 'Out of Stock', className: 'bg-rose-50 text-rose-700 border-rose-200' };

  const publisher = (initialBook as Record<string, unknown> | null)?.publisher;
  const publisherText = typeof publisher === 'string' && publisher.trim() ? publisher : 'Not provided';

  if (!open) return null;

  return (
    <div className="bookscan-modal-backdrop bookscan-fade-in">
      <div className="bookscan-modal-panel bookscan-scale-in">
        <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="rounded-full px-3 py-1 text-[11px] uppercase tracking-wide">
                Preview
              </Badge>
              <span className="text-xs text-slate-500">Review before adding to library</span>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Preview Book Details
            </h2>
            <p className="text-sm text-slate-600">
              Clean summary of metadata, inventory, and cover before confirm.
            </p>
          </div>

          <Button variant="ghost" size="icon" onClick={onCancel} aria-label="Close modal" className="rounded-full">
            <X className="h-5 w-5" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex max-h-[90vh] min-h-0 flex-col bg-slate-50/70">
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2 border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                  <LibraryBig className="h-5 w-5 text-blue-600" />
                  Book Information
                </CardTitle>
                <CardDescription>Metadata shown here is kept in sync with the current form state.</CardDescription>
              </CardHeader>

              <CardContent className="grid gap-4 pt-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="title" className="text-slate-700">
                      <BookOpen className="h-4 w-4 text-slate-500" />
                      Title
                    </Label>
                    <Input
                      id="title"
                      value={form.title ?? ''}
                      onChange={(e) => handleChange('title', e.target.value)}
                      placeholder="Book title"
                      required
                      className="bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="author" className="text-slate-700">
                      <User className="h-4 w-4 text-slate-500" />
                      Author
                    </Label>
                    <Input
                      id="author"
                      value={form.author ?? ''}
                      onChange={(e) => handleChange('author', e.target.value)}
                      placeholder="Author name"
                      required
                      className="bg-white"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="isbn" className="text-slate-700">
                      <BadgeInfo className="h-4 w-4 text-slate-500" />
                      ISBN
                    </Label>
                    <Input
                      id="isbn"
                      value={form.isbn ?? ''}
                      onChange={(e) => handleChange('isbn', e.target.value)}
                      placeholder="978-0-000000-00-0"
                      required
                      className="bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="publisher" className="text-slate-700">
                      <Building2 className="h-4 w-4 text-slate-500" />
                      Publisher
                    </Label>
                    <Input
                      id="publisher"
                      value={publisherText}
                      readOnly
                      className="bg-slate-100 text-slate-600"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="publishedYear" className="text-slate-700">
                      <Calendar className="h-4 w-4 text-slate-500" />
                      Published Year
                    </Label>
                    <Input
                      id="publishedYear"
                      type="number"
                      value={form.publishedYear ?? ''}
                      onChange={(e) => handleChange('publishedYear', e.target.value)}
                      placeholder="2024"
                      min="0"
                      className="bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="genre" className="text-slate-700">
                      <Tag className="h-4 w-4 text-slate-500" />
                      Genre / Category
                    </Label>
                    <Input
                      id="genre"
                      value={form.genre ?? ''}
                      onChange={(e) => handleChange('genre', e.target.value)}
                      placeholder="Fiction, Science, etc."
                      className="bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="copies" className="text-slate-700">
                      <Boxes className="h-4 w-4 text-slate-500" />
                      Copies
                    </Label>
                    <div className="rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600">
                      {totalCopies} total / {availableCopies} available
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="border-b border-slate-100">
                  <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                    <Shield className="h-5 w-5 text-emerald-600" />
                    Inventory Status
                  </CardTitle>
                  <CardDescription>Quick view of stock health and circulation.</CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-6">
                  <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-slate-500">Status</p>
                      <p className="mt-1 text-base font-semibold text-slate-900">{stockState.label}</p>
                    </div>
                    <Badge variant="outline" className={`rounded-full border px-3 py-1 ${stockState.className}`}>
                      {stockState.label}
                    </Badge>
                  </div>

                  <div className="grid gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <Label htmlFor="totalCopies" className="text-xs text-slate-500">
                        Total Copies
                      </Label>
                      <Input
                        id="totalCopies"
                        type="number"
                        min="1"
                        value={form.totalCopies ?? ''}
                        onChange={(e) => handleChange('totalCopies', e.target.value)}
                        className="mt-2 bg-white text-lg font-semibold text-slate-900"
                        placeholder="10"
                      />
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <Label htmlFor="availableCopies" className="text-xs text-slate-500">
                        Available Copies
                      </Label>
                      <Input
                        id="availableCopies"
                        type="number"
                        min="0"
                        value={form.availableCopies ?? ''}
                        onChange={(e) => handleChange('availableCopies', e.target.value)}
                        className="mt-2 bg-white text-lg font-semibold text-emerald-600"
                        placeholder="7"
                      />
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-xs text-slate-500">Borrowed Copies</p>
                      <p className="mt-1 text-2xl font-semibold text-slate-700">{borrowedCopies}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-slate-200 shadow-sm">
                <CardHeader className="border-b border-slate-100">
                  <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                    <ImageOff className="h-5 w-5 text-slate-500" />
                    Cover Preview
                  </CardTitle>
                  <CardDescription>Upload a cover image or review the current preview.</CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 pt-6">
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-inner">
                    <div className="aspect-[3/4] w-full">
                      <img
                        key={form.isbn}
                        src={form.isbn ? `https://covers.openlibrary.org/b/isbn/${form.isbn}-L.jpg` : (form.coverImage || FALLBACK_COVER)}
                        alt={form.title || 'Book cover preview'}
                        className="h-full w-full object-cover"
                        onLoad={(e) => {
                          const img = e.currentTarget;
                          if (img.naturalWidth > 1) return;
                          if (!img.dataset.fb) {
                            img.dataset.fb = '1';
                            img.src = `https://books.google.com/books/content?vid=ISBN${form.isbn}&printsec=frontcover&img=1&zoom=1`;
                          } else {
                            img.src = form.coverImage || FALLBACK_COVER;
                          }
                        }}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (!img.dataset.fb) {
                            img.dataset.fb = '1';
                            img.src = `https://books.google.com/books/content?vid=ISBN${form.isbn}&printsec=frontcover&img=1&zoom=1`;
                          } else {
                            img.src = form.coverImage || FALLBACK_COVER;
                          }
                        }}
                      />
                    </div>
                  </div>

                  {!form.coverImage && (
                    <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-sm text-slate-500">
                      <ImageOff className="h-4 w-4" />
                      No uploaded cover yet. A placeholder is shown.
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="coverImage" className="text-slate-700">
                      Upload cover image
                    </Label>
                    <Input
                      id="coverImage"
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleCoverUpload(e.target.files?.[0] ?? null)}
                      className="bg-white"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
            </div>
          </div>

          <div className="sticky bottom-0 z-20 flex items-center justify-between border-t border-slate-200 bg-white/95 px-6 py-4 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              {loading ? <Loader2 className="h-4 w-4 animate-spin text-blue-600" /> : <ChevronRight className="h-4 w-4 text-blue-600" />}
              Confirm to add this book to the library catalog.
            </div>

            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl px-5">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl px-5 shadow-sm">
                <Save className="h-4 w-4" />
                Confirm & Add Book
              </Button>
            </div>
          </div>
        </form>
      </div>

      {showConfirmModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50">
                <Save className="h-5 w-5 text-blue-600" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-slate-900">Confirm Add Book?</h3>
                <p className="text-sm text-slate-600">
                  This will save the current preview data and close the modal after confirmation.
                </p>
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 rounded-xl"
              >
                No
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmAdd()}
                className="flex-1 rounded-xl"
              >
                Yes, Add Book
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookPreviewForm;
