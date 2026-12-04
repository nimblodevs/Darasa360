import { useState, type Dispatch, type SetStateAction } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertCircle, Eye, FileCheck2, FileText, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DOCUMENT_SLOTS,
  formatFileSize,
  readFileAsDataUrl,
  type SchoolDocumentRecord,
} from '@/lib/school-profile';
import { cn } from '@/lib/utils';

interface SchoolDocumentsStepProps {
  documents: Record<string, SchoolDocumentRecord>;
  setDocuments: Dispatch<SetStateAction<Record<string, SchoolDocumentRecord>>>;
  requiredError?: string;
  onPreviewDocument?: (doc: SchoolDocumentRecord) => void;
}

const SLOT_ICONS: Record<string, typeof FileCheck2> = {
  registrationCertificate: FileCheck2,
  fireSafetyCertificate: ShieldCheck,
};

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_FILE_SIZE = 10 * 1024 * 1024;

export function SchoolDocumentsStep({
  documents,
  setDocuments,
  requiredError,
  onPreviewDocument,
}: SchoolDocumentsStepProps) {
  const location = useLocation();
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});

  async function handleFileSelected(
    slotKey: string,
    slotLabel: string,
    required: boolean,
    file: File | undefined
  ) {
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setFileErrors((prev) => ({
        ...prev,
        [slotKey]: 'Use a PDF, PNG, JPEG, or WebP file.',
      }));
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setFileErrors((prev) => ({
        ...prev,
        [slotKey]: 'Each document must be 10 MB or smaller.',
      }));
      return;
    }

    try {
      const url = await readFileAsDataUrl(file);
      setFileErrors((prev) => ({ ...prev, [slotKey]: '' }));
      setDocuments((prev) => ({
        ...prev,
        [slotKey]: {
          id: `doc-${slotKey}`,
          key: slotKey,
          label: slotLabel,
          originalName: file.name,
          mimeType: file.type,
          size: file.size,
          url,
          required,
        },
      }));
    } catch (error) {
      setFileErrors((prev) => ({
        ...prev,
        [slotKey]: error instanceof Error ? error.message : 'Unable to read selected file.',
      }));
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-forest/15 bg-mint/35 p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card text-forest ring-1 ring-border">
            <ShieldCheck aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-deep">Required for school verification</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Upload the school registration and fire safety certificates to continue. Documents
              are securely stored with your school profile.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {DOCUMENT_SLOTS.map((slot) => {
          const uploaded = documents[slot.key];
          const error = fileErrors[slot.key];
          const inputId = `wizard-doc-${slot.key}`;
          const Icon = SLOT_ICONS[slot.key] ?? FileText;

          return (
            <section
              key={slot.key}
              className={cn(
                'rounded-xl border p-4 transition-colors sm:p-5',
                error
                  ? 'border-error-border bg-error-soft/30'
                  : uploaded
                    ? 'border-forest/35 bg-mint/15'
                    : 'border-border bg-card'
              )}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-page text-forest ring-1 ring-border/70">
                  <Icon aria-hidden="true" className="size-[18px]" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h3 className="text-sm font-semibold text-deep">{slot.label}</h3>
                    <span aria-hidden="true" className="text-xs text-muted-foreground">
                      ·
                    </span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        slot.required ? 'text-error' : 'text-muted-foreground'
                      )}
                    >
                      {slot.required ? 'Required' : 'Optional'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{slot.description}</p>

                  {uploaded ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="truncate font-semibold text-forest">
                        {uploaded.originalName}
                      </span>
                      <span aria-hidden="true" className="text-muted-foreground">
                        ·
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {formatFileSize(uploaded.size)}
                      </span>
                    </div>
                  ) : null}

                  {error ? (
                    <p role="alert" className="mt-2 text-xs font-medium text-error">
                      {error}
                    </p>
                  ) : null}
                </div>

                <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                  {uploaded?.url ? (
                    onPreviewDocument ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 shrink-0 px-2.5 text-xs whitespace-nowrap"
                        aria-label={`Preview ${slot.label}`}
                        onClick={() => onPreviewDocument(uploaded)}
                      >
                        <Eye className="size-3.5" />
                        Preview
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 shrink-0 px-2.5 text-xs whitespace-nowrap"
                        asChild
                      >
                        <Link
                          to="/documents/preview"
                          state={{ document: uploaded, backgroundLocation: location }}
                          aria-label={`Preview ${slot.label}`}
                        >
                          <Eye className="size-3.5" />
                          Preview
                        </Link>
                      </Button>
                    )
                  ) : null}

                  <label
                    htmlFor={inputId}
                    className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground shadow-xs transition hover:bg-mint hover:text-forest focus-within:ring-2 focus-within:ring-forest sm:flex-initial whitespace-nowrap shrink-0"
                  >
                    <Upload aria-hidden="true" className="size-3.5" />
                    {uploaded ? 'Replace' : 'Choose file'}
                  </label>

                  {uploaded ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${slot.label}`}
                      className="size-9 shrink-0 text-muted-foreground hover:bg-error-soft hover:text-error"
                      onClick={() => {
                        setDocuments((prev) => {
                          const next = { ...prev };
                          delete next[slot.key];
                          return next;
                        });
                        setFileErrors((prev) => ({ ...prev, [slot.key]: '' }));
                      }}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </Button>
                  ) : null}

                  <input
                    id={inputId}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      void handleFileSelected(
                        slot.key,
                        slot.label,
                        slot.required,
                        event.target.files?.[0]
                      );
                      event.target.value = '';
                    }}
                    className="sr-only"
                  />
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {requiredError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-error-border bg-error-soft px-4 py-3 text-sm font-medium text-error"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{requiredError}</span>
        </div>
      ) : null}

      <p className="text-xs leading-5 text-muted-foreground">
        Accepted formats: PDF, PNG, JPG, WebP · Maximum size: 10 MB per document.
      </p>
    </div>
  );
}
