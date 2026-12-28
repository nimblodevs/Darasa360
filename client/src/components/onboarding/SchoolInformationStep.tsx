import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  Controller,
  type Control,
  type FieldErrors,
  type FieldNamesMarkedBoolean,
  type UseFormRegister,
  type UseFormSetValue,
  useWatch,
} from 'react-hook-form';
import {
  Fingerprint,
  Globe,
  ImagePlus,
  Link2,
  Quote,
  RefreshCw,
  School,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FloatingInput } from '@/components/ui/floating-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormInput, FormTextarea } from '@/components/onboarding/FormField';
import {
  generateSchoolCode,
  readFileAsDataUrl,
  slugifySchoolName,
  type SchoolDocumentRecord,
} from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type { OnboardingFormValues } from '@/schemas/onboardingSchema';

interface SchoolInformationStepProps {
  register: UseFormRegister<OnboardingFormValues>;
  documents: Record<string, SchoolDocumentRecord>;
  setDocuments: Dispatch<SetStateAction<Record<string, SchoolDocumentRecord>>>;
  logoPreview: string;
  setLogoPreview: Dispatch<SetStateAction<string>>;
  errors: FieldErrors<OnboardingFormValues>;
  dirtyFields: Partial<Readonly<FieldNamesMarkedBoolean<OnboardingFormValues>>>;
  setValue: UseFormSetValue<OnboardingFormValues>;
  control: Control<OnboardingFormValues>;
  schoolCode: string;
  setSchoolCode: Dispatch<SetStateAction<string>>;
  schoolCodeLoading: boolean;
  setSchoolCodeLoading: Dispatch<SetStateAction<boolean>>;
  schoolCodeError: string;
  setSchoolCodeError: Dispatch<SetStateAction<string>>;
  slugEdited: boolean;
  setSlugEdited: Dispatch<SetStateAction<boolean>>;
  demoRequest?: {
    referenceCode?: string;
    schoolName: string;
  } | null;
}

export function SchoolInformationStep({
  register,
  setDocuments,
  logoPreview,
  setLogoPreview,
  errors,
  dirtyFields,
  setValue,
  control,
  schoolCode,
  setSchoolCode,
  schoolCodeLoading,
  setSchoolCodeLoading,
  schoolCodeError,
  setSchoolCodeError,
  slugEdited,
  setSlugEdited,
  demoRequest,
}: SchoolInformationStepProps) {
  const [logoError, setLogoError] = useState('');
  const isSchoolNameLocked = Boolean(demoRequest?.schoolName?.trim());
  const values = useWatch({ control });
  const watchedSchoolName = values.schoolName ?? '';

  const fieldSuccess = (name: keyof OnboardingFormValues) =>
    Boolean(dirtyFields[name] && values[name] && !errors[name]);

  const schoolNameRegistration = register('schoolName', {
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const nextName = event.target.value;
      if (!slugEdited) {
        setValue('schoolSlug', slugifySchoolName(nextName), {
          shouldDirty: true,
          shouldValidate: Boolean(nextName.trim()),
        });
      }
      setSchoolCodeError('');
      setSchoolCodeLoading(false);
      setSchoolCode(nextName.trim() ? generateSchoolCode(nextName) : '');
    },
  });

  const schoolSlugRegistration = register('schoolSlug', {
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      setSlugEdited(Boolean(event.target.value.trim()));
    },
  });

  async function handleLogoChange(file: File | undefined) {
    setLogoError('');
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoError('Choose a PNG, JPEG, or WebP image for the school crest.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('School logo must be 2 MB or smaller.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLogoPreview(dataUrl);
      setDocuments((prev) => ({
        ...prev,
        schoolLogo: {
          id: 'doc-school-logo',
          key: 'schoolLogo',
          label: 'School Logo',
          originalName: file.name,
          mimeType: file.type,
          size: file.size,
          url: dataUrl,
        },
      }));
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'Unable to read logo file.');
    }
  }

  function handleRemoveLogo() {
    setLogoPreview('');
    setLogoError('');
    setDocuments((prev) => {
      if (!prev.schoolLogo) return prev;
      const next = { ...prev };
      delete next.schoolLogo;
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-page/55 p-4 text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
          <label
            htmlFor="onboarding-school-logo"
            title={logoPreview ? 'Click to change school logo' : 'Click to upload school logo'}
            className="grid size-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-dashed border-line-strong bg-card text-muted-foreground transition hover:border-forest hover:text-forest focus-within:ring-4 focus-within:ring-mint"
          >
            {logoPreview ? (
              <img
                src={logoPreview}
                alt="School crest preview"
                className="size-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <ImagePlus aria-hidden="true" className="size-6" />
            )}
            <input
              id="onboarding-school-logo"
              aria-label="Choose school logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                void handleLogoChange(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
          <div>
            <p className="text-sm font-semibold text-deep">School logo / crest</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Optional PNG, JPEG, or WebP emblem up to 2 MB.
            </p>
            {logoError ? (
              <p role="alert" className="mt-1 text-xs font-medium text-error">
                {logoError}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor="onboarding-school-logo"
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground shadow-xs transition hover:bg-mint hover:text-forest whitespace-nowrap shrink-0"
          >
            <ImagePlus aria-hidden="true" className="size-3.5" />
            <span>{logoPreview ? 'Replace logo' : 'Upload logo'}</span>
          </label>
          {logoPreview ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRemoveLogo}
              className="whitespace-nowrap shrink-0"
            >
              <X className="size-3.5" />
              Remove
            </Button>
          ) : null}
        </div>
      </div>

      {isSchoolNameLocked && demoRequest ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest/25 bg-mint/35 px-4 py-3 text-xs text-deep"
        >
          <span>
            Onboarding approved demo request
            {demoRequest.referenceCode ? (
              <span className="ml-1 font-mono font-semibold">{demoRequest.referenceCode}</span>
            ) : null}{' '}
            for <span className="font-semibold">{demoRequest.schoolName}</span>.
          </span>
          <span className="font-medium text-forest">School name verified</span>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(12rem,1fr)]">
        <FormInput
          id="onboard-school-name"
          label="School name"
          icon={School}
          autoComplete="organization"
          placeholder="e.g. Savannah Crest Academy"
          readOnly={isSchoolNameLocked}
          hint={
            isSchoolNameLocked
              ? 'Prefilled and locked from the approved demo request.'
              : undefined
          }
          error={errors.schoolName?.message}
          success={fieldSuccess('schoolName')}
          registration={schoolNameRegistration}
          required
        />

        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <FloatingInput
              id="onboard-school-code"
              label="School code"
              required
              showRequiredIndicator
              readOnly
              value={schoolCodeLoading ? 'Generating…' : schoolCode}
              startIcon={<Fingerprint aria-hidden="true" className="size-4" />}
              containerClassName="flex-1"
              className="font-mono font-medium text-foreground"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label="Regenerate school code"
              disabled={!watchedSchoolName.trim() || schoolCodeLoading}
              onClick={() => {
                setSchoolCodeError('');
                setSchoolCode(generateSchoolCode(watchedSchoolName));
              }}
            >
              <RefreshCw className="size-4" />
            </Button>
          </div>
          {schoolCodeError ? (
            <p role="alert" className="text-xs font-medium text-error">
              {schoolCodeError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Auto-generated school code.</p>
          )}
        </div>
      </div>

      <fieldset className="space-y-4 rounded-xl border border-border bg-page/45 p-4 sm:p-5">
        <legend className="px-1.5 text-sm font-semibold text-deep">School identifiers</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput
            id="onboard-nemis"
            label="NEMIS code"
            icon={ShieldCheck}
            placeholder="e.g. NEMIS-47291"
            error={errors.schoolNemisNo?.message}
            success={fieldSuccess('schoolNemisNo')}
            registration={register('schoolNemisNo')}
          />
          <FormInput
            id="onboard-kra-pin"
            label="KRA PIN"
            icon={ShieldCheck}
            placeholder="e.g. P051948201K"
            error={errors.schoolKraPin?.message}
            success={fieldSuccess('schoolKraPin')}
            registration={register('schoolKraPin')}
          />
          <FormInput
            id="onboard-school-slug"
            label="School slug"
            icon={Link2}
            placeholder="savannah-crest-academy"
            error={errors.schoolSlug?.message}
            success={fieldSuccess('schoolSlug')}
            hint={`Workspace path: darasa360.school/${values.schoolSlug || 'your-school'}`}
            registration={schoolSlugRegistration}
            required
          />
          <FormInput
            id="onboard-domain"
            label="Custom domain (optional)"
            icon={Globe}
            placeholder="e.g. savannah.ac.ke"
            error={errors.domain?.message}
            success={fieldSuccess('domain')}
            registration={register('domain')}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="onboard-status" className="text-xs font-semibold text-deep">
              Target workspace status (after approval)
            </Label>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="onboard-status" className="h-10 bg-card px-3 sm:max-w-xs">
                    <SelectValue placeholder="Select target status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="TRIAL">Trial</SelectItem>
                    <SelectItem value="SUSPENDED">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-xs text-muted-foreground">
              Every newly onboarded school starts in pending approval until reviewed and activated
              by a platform super administrator.
            </p>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-deep">School structure</legend>
        <p className="text-xs leading-5 text-muted-foreground">
          Is this a standalone school or does it operate multiple branches?
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              value: 'standalone' as const,
              title: 'Standalone school',
              description: 'One school campus and unified operations.',
            },
            {
              value: 'multi-branch' as const,
              title: 'Multiple branches',
              description: 'Manage several campus locations under one school.',
            },
          ].map((option) => {
            const active = values.schoolType === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
                  active
                    ? 'border-forest bg-mint/45 ring-1 ring-forest/20'
                    : 'border-border bg-card hover:bg-page/60'
                )}
              >
                <input
                  type="radio"
                  value={option.value}
                  className="mt-1 size-4 accent-forest focus-visible:ring-2 focus-visible:ring-forest"
                  {...register('schoolType', {
                    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                      if (event.target.value === 'standalone') {
                        setValue('branches', [], {
                          shouldDirty: true,
                          shouldValidate: false,
                        });
                      } else if (!values.branches || values.branches.length === 0) {
                        setValue(
                          'branches',
                          [
                            {
                              id: 'branch-1',
                              name: '',
                              code: 'BR-01',
                              timezone: 'Africa/Nairobi',
                              currency: 'KES',
                              county: '',
                              subCounty: '',
                              ward: '',
                              area: '',
                              latitude: '',
                              longitude: '',
                              nearestLandmark: '',
                              branchAdminTitle: '',
                              branchAdminName: '',
                              branchAdminEmail: '',
                              branchAdminMobile: '',
                              branchAdminAlternativeMobile: '',
                            },
                          ],
                          { shouldDirty: true, shouldValidate: false }
                        );
                      }
                    },
                  })}
                />
                <span>
                  <span className="block text-sm font-semibold text-deep">{option.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {errors.schoolType?.message ? (
          <p role="alert" className="text-xs font-medium text-error">
            {errors.schoolType.message}
          </p>
        ) : null}
      </fieldset>

      <FormInput
        id="onboard-motto"
        label="School motto"
        icon={Quote}
        placeholder="e.g. Wisdom and Courage"
        error={errors.schoolMotto?.message}
        success={fieldSuccess('schoolMotto')}
        registration={register('schoolMotto')}
        required
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormTextarea
          id="onboard-vision"
          label="Vision statement"
          rows={3}
          placeholder="Describe the school's long-term vision..."
          error={errors.visionStatement?.message}
          success={fieldSuccess('visionStatement')}
          registration={register('visionStatement')}
          required
        />
        <FormTextarea
          id="onboard-mission"
          label="Mission statement"
          rows={3}
          placeholder="Describe how the school delivers its mission..."
          error={errors.missionStatement?.message}
          success={fieldSuccess('missionStatement')}
          registration={register('missionStatement')}
          required
        />
      </div>
    </div>
  );
}
