import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { useLocation, useNavigate, type Location } from 'react-router-dom';

export interface PreviewableDocument {
  id?: string;
  key?: string;
  label?: string;
  originalName?: string;
  fileName?: string;
  contentType?: string;
  mimeType?: string;
  size?: number;
  url?: string;
}

export interface DocumentPreviewLocationState {
  document?: PreviewableDocument;
  backgroundLocation?: Location;
}

const SAFE_DATA_URL_PREFIX =
  /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/i;

function getPreviewType(doc?: PreviewableDocument): 'pdf' | 'image' | 'unsupported' {
  const contentType = (doc?.contentType || doc?.mimeType || '').toLowerCase();
  if (contentType === 'application/pdf') return 'pdf';
  if (contentType.startsWith('image/') && contentType !== 'image/svg+xml') return 'image';

  const filename = doc?.originalName || doc?.fileName || '';
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';
  if (extension === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp'].includes(extension)) return 'image';
  return 'unsupported';
}

function getSafeDocumentUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();

  if (trimmed.startsWith('data:')) {
    return SAFE_DATA_URL_PREFIX.test(trimmed) ? trimmed : null;
  }

  try {
    const url = new URL(trimmed, window.location.origin);
    if (
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && url.origin === window.location.origin) ||
      (url.protocol === 'blob:' && trimmed.startsWith(`blob:${window.location.origin}/`))
    ) {
      return url.href;
    }
  } catch {
    return null;
  }

  return null;
}

function ImagePreview({ url, fileName }: { url: string; fileName: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="max-w-md px-6 py-12 text-center">
        <FileText aria-hidden="true" className="mx-auto size-10 text-muted-foreground/50" />
        <h2 className="mt-4 text-base font-semibold text-deep">Image preview unavailable</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This image could not be rendered here. Download the file to open it.
        </p>
      </div>
    );
  }

  return (
    <div className="grid min-h-0 w-full place-items-center p-4 sm:p-8">
      <img
        src={url}
        alt={fileName}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
      />
    </div>
  );
}

export function DocumentPreviewPage() {
  const location = useLocation();
  const state = (location.state as DocumentPreviewLocationState | null) ?? null;
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const doc = state?.document;
  const url = getSafeDocumentUrl(doc?.url);
  const previewType = getPreviewType(doc);
  const fileName = doc?.originalName || doc?.fileName || doc?.label || 'Document';

  const closePreview = useCallback(() => {
    if (state?.backgroundLocation) {
      navigate(-1);
    } else {
      navigate('/', { replace: true });
    }
  }, [navigate, state?.backgroundLocation]);

  useEffect(() => {
    const previouslyFocused = window.document.activeElement;
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePreview();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusableElements = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], iframe, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusableElements?.length) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && window.document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && window.document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    window.document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.document.removeEventListener('keydown', handleKeyDown);
      window.document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, [closePreview]);

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center overflow-hidden bg-[#091410]/70 p-2 backdrop-blur-sm sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closePreview();
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
      >
        <header className="flex min-w-0 items-center gap-2.5 border-b border-line p-3 sm:gap-3 sm:px-6 sm:py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint text-forest">
            <FileText aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-forest">
              Document preview
            </p>
            <h1
              id={titleId}
              title={fileName}
              className="mt-1 truncate text-sm font-semibold text-deep sm:text-base"
            >
              {fileName}
            </h1>
            {doc?.label ? (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{doc.label}</p>
            ) : null}
          </div>
          {url ? (
            <a
              href={url}
              download={fileName}
              target="_blank"
              rel="noreferrer"
              aria-label={`Download ${fileName}`}
              className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-forest px-3 text-sm font-semibold text-on-forest transition-colors hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none sm:h-10 sm:min-w-10 sm:px-4"
            >
              <Download aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Download</span>
              <ExternalLink aria-hidden="true" className="hidden size-3.5 opacity-70 sm:block" />
            </a>
          ) : null}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closePreview}
            aria-label="Close document preview"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-line text-muted-foreground transition hover:bg-page hover:text-deep focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none sm:size-10"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <section
          aria-label="Document content"
          className="grid min-h-0 flex-1 place-items-center overflow-auto bg-page"
        >
          {!doc ? (
            <p className="max-w-md px-6 py-12 text-center text-sm text-muted-foreground">
              Preview unavailable. Open a document from a school profile or application.
            </p>
          ) : !url ? (
            <p role="alert" className="max-w-md px-6 py-12 text-center text-sm text-error">
              This document link is invalid or has expired. Close this preview and open the document
              again.
            </p>
          ) : previewType === 'pdf' ? (
            <iframe
              title={`Preview of ${fileName}`}
              src={url}
              className="h-full min-h-0 w-full bg-white"
            />
          ) : previewType === 'image' ? (
            <ImagePreview key={url} url={url} fileName={fileName} />
          ) : (
            <div className="max-w-md px-6 py-12 text-center">
              <FileText aria-hidden="true" className="mx-auto size-10 text-muted-foreground/50" />
              <h2 className="mt-4 text-base font-semibold text-deep">Preview not supported</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This file type can’t be displayed here. Download the file to open it.
              </p>
            </div>
          )}
        </section>
      </section>
    </div>
  );
}

export default DocumentPreviewPage;
