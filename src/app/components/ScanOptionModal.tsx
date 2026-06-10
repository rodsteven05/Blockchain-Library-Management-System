import { X, ScanLine, PencilLine } from 'lucide-react';

type ScanOptionModalProps = {
  open: boolean;
  onScan: () => void;
  onManual: () => void;
  onClose: () => void;
};

const ScanOptionModal = ({ open, onScan, onManual, onClose }: ScanOptionModalProps) => {
  if (!open) return null;

  return (
    <div className="bookscan-modal-backdrop bookscan-fade-in" role="dialog" aria-modal="true" aria-labelledby="bookscan-option-title">
      <div className="bookscan-modal-panel bookscan-scale-in">
        <div className="bookscan-modal-header">
          <div>
            <h2 id="bookscan-option-title" className="text-xl font-semibold text-slate-900">
              Add Book
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Choose how you want to add the book record.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close add book options"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="bookscan-modal-body grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={onScan}
            className="group rounded-2xl border border-blue-200 bg-blue-50 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-100"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
              <ScanLine className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900">Input ISBN</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Enter an ISBN manually to fetch book details and auto-fill the form.
            </p>
          </button>

          <button
            type="button"
            onClick={onManual}
            className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm">
              <PencilLine className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900">Manual Input</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Open the existing add book form and keep the current save flow unchanged.
            </p>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ScanOptionModal;
