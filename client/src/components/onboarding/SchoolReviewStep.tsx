import type { ReactNode } from 'react';
import {
  Controller,
  type Control,
  type DeepPartial,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import {
  Building2,
  Eye,
  FileCheck2,
  MapPin,
  Pencil,
  Phone,
  Quote,
  UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { DOCUMENT_SLOTS, formatFileSize, type SchoolDocumentRecord } from '@/lib/school-profile';
import type { OnboardingFormValues } from '@/schemas/onboardingSchema';

function ReviewRow({ label, value }: { label: string; value?: string | null }) {
  const hasValue = Boolean(value?.toString().trim());
  return (
    <div className="grid min-w-0 gap-1 sm:grid-cols-[170px_1fr] sm:gap-4">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-sm leading-relaxed text-foreground whitespace-pre-wrap">
        {hasValue ? value : <span className="text-muted-foreground">Not provided</span>}
      </dd>
    </div>
  );
}

function ReviewSection({
  title,
  icon: Icon,
  onEdit,
  children,
}: {
  title: string;
  icon: typeof Quote;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-page/55 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-mint text-forest">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <h3 className="text-sm font-semibold text-deep">{title}</h3>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onEdit} className="whitespace-nowrap">
          <Pencil className="size-3.5" />
          Edit
        </Button>
      </div>
      <dl className="space-y-3">{children}</dl>
    </section>
  );
}

interface SchoolReviewStepProps {
  values: DeepPartial<OnboardingFormValues>;
  documents: Record<string, SchoolDocumentRecord>;
  errors: FieldErrors<OnboardingFormValues>;
  register: UseFormRegister<OnboardingFormValues>;
  control: Control<OnboardingFormValues>;
  onEditSection: (stepIndex: number) => void;
  schoolCode: string;
  onPreviewDocument?: (doc: SchoolDocumentRecord) => void;
}

export function SchoolReviewStep({
  values,
  documents,
  errors,
  control,
  onEditSection,
  schoolCode,
  onPreviewDocument,
}: SchoolReviewStepProps) {
  const location = useLocation();
  const isMultiBranch = values.schoolType === 'multi-branch';
  const branchesList = isMultiBranch
    ? (values.branches ?? []).filter((branch): branch is NonNullable<typeof branch> =>
        Boolean(branch)
      )
    : [];
  const ownershipsList = (values.ownerships ?? []).filter(
    (owner): owner is NonNullable<typeof owner> => Boolean(owner)
  );

  return (
    <div className="space-y-5">
      <ReviewSection title="School identity" icon={Quote} onEdit={() => onEditSection(0)}>
        <ReviewRow label="School name" value={values.schoolName} />
        <ReviewRow label="School logo" value={documents.schoolLogo?.originalName} />
        <ReviewRow label="School code" value={schoolCode} />
        <ReviewRow label="NEMIS code" value={values.schoolNemisNo} />
        <ReviewRow label="KRA PIN" value={values.schoolKraPin} />
        <ReviewRow label="School slug" value={values.schoolSlug} />
        <ReviewRow label="Custom domain" value={values.domain} />
        <ReviewRow label="Target status (post-approval)" value={values.status} />
        <ReviewRow
          label="School structure"
          value={isMultiBranch ? 'Multiple branches' : 'Standalone school'}
        />
        <ReviewRow label="Motto" value={values.schoolMotto} />
        <ReviewRow label="Vision" value={values.visionStatement} />
        <ReviewRow label="Mission" value={values.missionStatement} />
      </ReviewSection>

      <ReviewSection title="Location details" icon={MapPin} onEdit={() => onEditSection(1)}>
        {!isMultiBranch ? (
          <>
            <ReviewRow label="County" value={values.schoolLocation?.county} />
            <ReviewRow label="Sub County" value={values.schoolLocation?.subCounty} />
            <ReviewRow label="Ward" value={values.schoolLocation?.ward} />
            <ReviewRow label="Area" value={values.schoolLocation?.area} />
            <ReviewRow label="Latitude" value={values.schoolLocation?.latitude} />
            <ReviewRow label="Longitude" value={values.schoolLocation?.longitude} />
            <ReviewRow label="Nearest Landmark" value={values.schoolLocation?.nearestLandmark} />
            <ReviewRow
              label="Campus Admin"
              value={
                [values.primaryBranchAdminName, values.primaryBranchAdminEmail]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
            />
          </>
        ) : branchesList.length === 0 ? (
          <p className="text-xs text-muted-foreground">No branches added yet.</p>
        ) : (
          <div className="space-y-3">
            {branchesList.map((branch, index) => (
              <div
                key={branch.id || `${branch.name}-${index}`}
                className="space-y-3 rounded-lg border border-border bg-card p-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-deep">
                  <Building2 aria-hidden="true" className="size-4 text-forest" />
                  <span>{branch.name || `Branch ${index + 1}`}</span>
                </div>
                <div className="space-y-2.5">
                  <ReviewRow label="County" value={branch.county} />
                  <ReviewRow label="Sub County" value={branch.subCounty} />
                  <ReviewRow label="Ward" value={branch.ward} />
                  <ReviewRow label="Area" value={branch.area} />
                  <ReviewRow label="Latitude" value={branch.latitude} />
                  <ReviewRow label="Longitude" value={branch.longitude} />
                  <ReviewRow label="Nearest Landmark" value={branch.nearestLandmark} />
                  <ReviewRow
                    label="Branch Admin"
                    value={
                      [branch.branchAdminName, branch.branchAdminEmail]
                        .filter(Boolean)
                        .join(' · ') || undefined
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </ReviewSection>

      <ReviewSection title="School documents" icon={FileCheck2} onEdit={() => onEditSection(2)}>
        {DOCUMENT_SLOTS.map((slot) => {
          const doc = documents[slot.key];
          return (
            <div key={slot.key} className="grid min-w-0 gap-1 sm:grid-cols-[170px_1fr] sm:gap-4">
              <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {slot.label}
              </dt>
              <dd className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm text-foreground">
                {doc ? (
                  <>
                    <span className="min-w-0 truncate">
                      {doc.originalName}{' '}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        ({formatFileSize(doc.size)})
                      </span>
                    </span>
                    {doc.url ? (
                      onPreviewDocument ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 shrink-0 px-2.5 text-xs whitespace-nowrap"
                          aria-label={`Preview ${slot.label}`}
                          onClick={() => onPreviewDocument(doc)}
                        >
                          <Eye className="size-3.5" />
                          Preview
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 shrink-0 px-2.5 text-xs whitespace-nowrap"
                          asChild
                        >
                          <Link
                            to="/documents/preview"
                            state={{ document: doc, backgroundLocation: location }}
                            aria-label={`Preview ${slot.label}`}
                          >
                            <Eye className="size-3.5" />
                            Preview
                          </Link>
                        </Button>
                      )
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted-foreground">Not provided</span>
                )}
              </dd>
            </div>
          );
        })}
      </ReviewSection>

      <ReviewSection title="Contact details" icon={Phone} onEdit={() => onEditSection(3)}>
        <ReviewRow label="Phone" value={values.officialPhone} />
        <ReviewRow label="Email" value={values.schoolEmail} />
        <ReviewRow label="Website" value={values.website} />
        {isMultiBranch || values.headOfficeAddress ? (
          <ReviewRow label="Head Office Address" value={values.headOfficeAddress} />
        ) : null}
      </ReviewSection>

      <ReviewSection
        title="Ownership & School Admin"
        icon={UserRound}
        onEdit={() => onEditSection(3)}
      >
        <div className="space-y-3">
          {ownershipsList.map((ownership, index) => (
            <div
              key={ownership.id || `${ownership.schoolAdminEmail}-${index}`}
              className="space-y-2.5 rounded-lg border border-border bg-card p-4"
            >
              <ReviewRow
                label={index === 0 ? 'Primary admin ownership' : `Ownership ${index + 1}`}
                value={
                  ownership.ownershipType === 'public'
                    ? 'Public'
                    : ownership.ownershipType === 'private'
                      ? 'Private'
                      : undefined
                }
              />
              <ReviewRow label="School Admin Name" value={ownership.schoolAdminName} />
              <ReviewRow label="School Admin Email" value={ownership.schoolAdminEmail} />
              <ReviewRow label="School Admin Mobile" value={ownership.schoolAdminMobile} />
              {ownership.alternativeMobile ? (
                <ReviewRow label="Alternative Mobile" value={ownership.alternativeMobile} />
              ) : null}
            </div>
          ))}
        </div>
      </ReviewSection>

      <div className="rounded-xl border border-border bg-mint/25 p-4">
        <Controller
          control={control}
          name="confirmedAccurate"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <Checkbox
                id="onboard-confirm-accurate"
                checked={Boolean(field.value)}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                className="mt-0.5"
              />
              <div className="space-y-1">
                <Label
                  htmlFor="onboard-confirm-accurate"
                  className="cursor-pointer text-sm font-medium leading-snug text-deep"
                >
                  I confirm that all school details, locations, and administrator records are
                  accurate.
                </Label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Submitting sends this school to the Darasa360° approval queue for compliance and
                  super admin verification before workspace activation.
                </p>
                {errors.confirmedAccurate?.message ? (
                  <p role="alert" className="text-xs font-medium text-error">
                    {errors.confirmedAccurate.message}
                  </p>
                ) : null}
              </div>
            </div>
          )}
        />
      </div>
    </div>
  );
}
