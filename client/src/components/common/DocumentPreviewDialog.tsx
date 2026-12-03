import { useEffect, useId, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  Download,
  ExternalLink,
  FileText,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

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

export interface DocumentPreviewDialogProps {
  document?: PreviewableDocument | null;
  open?: boolean;
  onClose: () => void;
}

const SAFE_DATA_URL_PREFIX =
  /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/i;

export function getPreviewType(
  doc?: PreviewableDocument | null
): 'pdf' | 'image' | 'unsupported' {
  const contentType = (doc?.contentType || doc?.mimeType || '').toLowerCase();
  if (contentType === 'application/pdf') return 'pdf';
  if (contentType.startsWith('image/') && contentType !== 'image/svg+xml') return 'image';

  const filename = doc?.originalName || doc?.fileName || '';
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';
  if (extension === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp'].includes(extension)) return 'image';
  return 'unsupported';
}

export function getSafeDocumentUrl(value: unknown): string | null {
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

function formatDocumentSize(bytes?: number): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseBase64DataUrl(
  dataUrl: string
): { mimeType: string; bytes: Uint8Array<ArrayBuffer> } | null {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!match) return null;

  try {
    const mimeType = match[1];
    const binary = atob(match[2]);
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { mimeType, bytes };
  } catch {
    return null;
  }
}

function useSafeDownloadUrl(url: string | null): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!url || !url.startsWith('data:')) {
      setBlobUrl(null);
      return;
    }

    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setBlobUrl(null);
      return;
    }

    const parsed = parseBase64DataUrl(url);
    if (!parsed) {
      setBlobUrl(null);
      return;
    }

    const blob = new Blob([parsed.bytes], { type: parsed.mimeType });
    const objectUrl = URL.createObjectURL(blob);
    setBlobUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (!url) return null;
  if (url.startsWith('data:')) return blobUrl ?? url;
  return url;
}

function ImagePreview({ url, fileName }: { url: string; fileName: string }) {
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);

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

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center p-4 sm:p-8">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-auto">
        <img
          src={url}
          alt={fileName}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={zoom !== 1 ? { transform: `scale(${zoom})`, transformOrigin: 'center' } : undefined}
          className="max-h-full max-w-full rounded-xl object-contain shadow-sm transition-transform duration-150"
        />
      </div>

      <div
        role="group"
        aria-label="Image zoom controls"
        className="mt-3 inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-1.5 py-1 shadow-sm"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
          disabled={zoom <= 0.5}
          aria-label="Zoom out"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-soft hover:text-deep disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
        >
          <ZoomOut aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label={`Reset zoom (${zoomPercent}%)`}
          className="min-w-12 rounded-lg px-2 py-1 text-xs font-semibold tabular-nums text-deep transition hover:bg-soft focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
          disabled={zoom >= 2.5}
          aria-label="Zoom in"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-soft hover:text-deep disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
        >
          <ZoomIn aria-hidden="true" className="size-4" />
        </button>
        {zoom !== 1 ? (
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Fit image to screen"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-soft hover:text-deep focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  totalPages,
  zoom,
  maxWidth,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  totalPages: number;
  zoom: number;
  maxWidth: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvas) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = Math.max(260, Math.min(maxWidth - 32, 860));
        const fitScale = baseViewport.width > 0 ? targetWidth / baseViewport.width : 1;
        const viewport = page.getViewport({ scale: fitScale * zoom });
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
        canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvas,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });
        await renderTask.promise;
      } catch (err) {
        if (
          cancelled ||
          (err instanceof Error && err.name === 'RenderingCancelledException')
        ) {
          return;
        }
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom, maxWidth]);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <canvas
        ref={canvasRef}
        aria-label={`Page ${pageNumber} of ${totalPages}`}
        className="max-w-none rounded-lg border border-line bg-white shadow-sm"
      />
      {totalPages > 1 ? (
        <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
          Page {pageNumber} of {totalPages}
        </span>
      ) : null}
    </div>
  );
}

function PdfCanvasPreview({
  url,
  fileName,
  downloadHref,
  isCrossOriginHttp,
}: {
  url: string;
  fileName: string;
  downloadHref: string;
  isCrossOriginHttp: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [containerWidth, setContainerWidth] = useState(860);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;

    async function loadPdf() {
      setLoading(true);
      setFailed(false);
      setPdfDoc(null);
      setNumPages(0);

      try {
        let bytes: Uint8Array;
        if (url.startsWith('data:')) {
          const parsed = parseBase64DataUrl(url);
          if (!parsed) throw new Error('Invalid PDF data URL');
          bytes = parsed.bytes;
        } else {
          const response = await fetch(url);
          if (!response.ok) throw new Error('Unable to read PDF document');
          bytes = new Uint8Array(await response.arrayBuffer());
        }

        const [pdfjsLib, workerModule] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        ]);
        if (cancelled) return;

        pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
        const task = pdfjsLib.getDocument({ data: bytes.slice() });
        loadingTask = task;

        const loaded = await task.promise;
        if (cancelled) {
          void task.destroy();
          return;
        }

        setPdfDoc(loaded);
        setNumPages(loaded.numPages);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      }
    }

    void loadPdf();

    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [url]);

  if (failed) {
    return (
      <div className="max-w-md px-6 py-12 text-center">
        <FileText aria-hidden="true" className="mx-auto size-10 text-muted-foreground/50" />
        <h2 className="mt-4 text-base font-semibold text-deep">PDF preview unavailable</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This PDF could not be rendered in the browser viewer. Download the file to open it.
        </p>
        <a
          href={downloadHref}
          download={fileName}
          target={isCrossOriginHttp ? '_blank' : undefined}
          rel={isCrossOriginHttp ? 'noopener noreferrer' : undefined}
          className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-forest px-4 text-sm font-semibold text-on-forest transition-colors hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
        >
          <Download aria-hidden="true" className="size-4" />
          Download file
        </a>
      </div>
    );
  }

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div
      role="region"
      aria-label={`PDF preview of ${fileName}`}
      className="relative flex h-full min-h-0 w-full flex-col"
    >
      <div
        ref={containerRef}
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-4 overflow-auto p-4 sm:p-6"
      >
        {loading ? (
          <div className="my-auto text-xs font-medium text-muted-foreground">
            Loading PDF preview…
          </div>
        ) : pdfDoc ? (
          Array.from({ length: numPages }, (_, index) => (
            <PdfPageCanvas
              key={`${url}-page-${index + 1}`}
              pdfDoc={pdfDoc}
              pageNumber={index + 1}
              totalPages={numPages}
              zoom={zoom}
              maxWidth={containerWidth}
            />
          ))
        ) : null}
      </div>

      {!loading && numPages > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-2">
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {numPages} {numPages === 1 ? 'page' : 'pages'}
          </span>
          <div
            role="group"
            aria-label="PDF zoom controls"
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-page px-1.5 py-1"
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
              disabled={zoom <= 0.5}
              aria-label="Zoom out PDF"
              className="grid size-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-soft hover:text-deep disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
            >
              <ZoomOut aria-hidden="true" className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label={`Reset PDF zoom (${zoomPercent}%)`}
              className="min-w-11 rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums text-deep transition hover:bg-soft focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2}
              aria-label="Zoom in PDF"
              className="grid size-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-soft hover:text-deep disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
            >
              <ZoomIn aria-hidden="true" className="size-3.5" />
            </button>
            {zoom !== 1 ? (
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Fit PDF to width"
                className="grid size-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-soft hover:text-deep focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function DocumentPreviewDialog({
  document: doc,
  open = true,
  onClose,
}: DocumentPreviewDialogProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const [pdfLoaded, setPdfLoaded] = useState(false);

  const url = getSafeDocumentUrl(doc?.url);
  const downloadHref = useSafeDownloadUrl(url);
  const previewType = getPreviewType(doc);
  const fileName = doc?.originalName || doc?.fileName || doc?.label || 'Document';
  const formattedSize = formatDocumentSize(doc?.size);
  const subtitle = [doc?.label, formattedSize].filter(Boolean).join(' · ');

  const isLocalPdf = Boolean(url && (url.startsWith('data:') || url.startsWith('blob:')));
  const isCrossOriginHttp = (() => {
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) return false;
    try {
      return new URL(url).origin !== window.location.origin;
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    setPdfLoaded(false);
  }, [url]);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = window.document.activeElement;
    const previousOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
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
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center overflow-hidden bg-[#091410]/70 p-2 backdrop-blur-sm sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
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
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                {subtitle}
              </p>
            ) : null}
          </div>
          {downloadHref ? (
            <a
              href={downloadHref}
              download={fileName}
              target={isCrossOriginHttp ? '_blank' : undefined}
              rel={isCrossOriginHttp ? 'noopener noreferrer' : undefined}
              aria-label={`Download ${fileName}`}
              className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-forest px-3 text-sm font-semibold text-on-forest transition-colors hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none sm:h-10 sm:min-w-10 sm:px-4"
            >
              <Download aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Download</span>
              {isCrossOriginHttp ? (
                <ExternalLink
                  aria-hidden="true"
                  className="hidden size-3.5 opacity-70 sm:block"
                />
              ) : null}
            </a>
          ) : null}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-line text-muted-foreground transition hover:bg-page hover:text-deep focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none sm:size-10"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <section
          aria-label="Document content"
          className="relative grid min-h-0 flex-1 place-items-center overflow-auto bg-page"
        >
          {!doc ? (
            <p className="max-w-md px-6 py-12 text-center text-sm text-muted-foreground">
              Preview unavailable. Open a document from a school profile or application.
            </p>
          ) : !url ? (
            <p role="alert" className="max-w-md px-6 py-12 text-center text-sm text-error">
              This document link is invalid or has expired. Close this preview and open the
              document again.
            </p>
          ) : previewType === 'pdf' ? (
            isLocalPdf ? (
              <PdfCanvasPreview
                key={url}
                url={url}
                fileName={fileName}
                downloadHref={downloadHref ?? url}
                isCrossOriginHttp={isCrossOriginHttp}
              />
            ) : (
              <div className="flex h-full min-h-0 w-full flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-soft px-4 py-2 text-xs text-muted-foreground">
                  <span>
                    If the embedded preview is blocked by the document host, open it in a new tab.
                  </span>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-forest hover:underline focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
                  >
                    Open in new tab
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                </div>
                <div className="relative min-h-0 flex-1">
                  {!pdfLoaded ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center bg-page/60 text-xs font-medium text-muted-foreground"
                    >
                      Loading PDF preview…
                    </div>
                  ) : null}
                  <iframe
                    title={`Preview of ${fileName}`}
                    src={url}
                    onLoad={() => setPdfLoaded(true)}
                    className="h-full min-h-0 w-full bg-white"
                  />
                </div>
              </div>
            )
          ) : previewType === 'image' ? (
            <ImagePreview key={url} url={url} fileName={fileName} />
          ) : (
            <div className="max-w-md px-6 py-12 text-center">
              <FileText
                aria-hidden="true"
                className="mx-auto size-10 text-muted-foreground/50"
              />
              <h2 className="mt-4 text-base font-semibold text-deep">
                Preview not supported
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This file type can’t be displayed here. Download the file to open it.
              </p>
              <a
                href={downloadHref ?? url}
                download={fileName}
                target={isCrossOriginHttp ? '_blank' : undefined}
                rel={isCrossOriginHttp ? 'noopener noreferrer' : undefined}
                className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-forest px-4 text-sm font-semibold text-on-forest transition-colors hover:bg-forest-dark focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none"
              >
                <Download aria-hidden="true" className="size-4" />
                Download file
              </a>
            </div>
          )}
        </section>
      </section>
    </div>
  );
}

export default DocumentPreviewDialog;
