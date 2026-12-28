import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormClearErrors,
  type UseFormRegister,
  type UseFormSetValue,
  useFieldArray,
} from 'react-hook-form';
import {
  Building2,
  MapPin,
  MapPinned,
  Mail,
  Phone,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { UseDeviceLocationButton } from '@/components/common/UseDeviceLocationButton';
import { FormInput } from '@/components/onboarding/FormField';
import { BRANCH_ADMIN_TITLES, CURRENCIES, TIMEZONES } from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import type { OnboardingFormValues } from '@/schemas/onboardingSchema';

interface LocationFieldsProps {
  prefix: 'schoolLocation' | `branches.${number}`;
  idPrefix: string;
  register: UseFormRegister<OnboardingFormValues>;
  setValue: UseFormSetValue<OnboardingFormValues>;
  errors?: {
    county?: { message?: string };
    subCounty?: { message?: string };
    ward?: { message?: string };
    area?: { message?: string };
    latitude?: { message?: string };
    longitude?: { message?: string };
    nearestLandmark?: { message?: string };
  };
}

function LocationFields({ prefix, idPrefix, register, setValue, errors }: LocationFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput
        id={`${idPrefix}-county`}
        label="County"
        icon={MapPinned}
        placeholder="e.g. Nairobi"
        error={errors?.county?.message}
        registration={register(`${prefix}.county`)}
        required
      />
      <FormInput
        id={`${idPrefix}-subCounty`}
        label="Sub county"
        icon={MapPinned}
        placeholder="e.g. Langata"
        error={errors?.subCounty?.message}
        registration={register(`${prefix}.subCounty`)}
        required
      />
      <FormInput
        id={`${idPrefix}-ward`}
        label="Ward"
        icon={MapPinned}
        placeholder="e.g. Karen"
        error={errors?.ward?.message}
        registration={register(`${prefix}.ward`)}
        required
      />
      <FormInput
        id={`${idPrefix}-area`}
        label="Area"
        icon={MapPin}
        placeholder="e.g. Karen Hardy"
        error={errors?.area?.message}
        registration={register(`${prefix}.area`)}
        required
      />
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 sm:col-span-2">
        <span className="text-xs font-medium text-muted-foreground">GPS coordinates</span>
        <UseDeviceLocationButton
          onLocated={({ latitude, longitude }) => {
            setValue(`${prefix}.latitude`, latitude, { shouldDirty: true, shouldValidate: true });
            setValue(`${prefix}.longitude`, longitude, { shouldDirty: true, shouldValidate: true });
          }}
        />
      </div>
      <FormInput
        id={`${idPrefix}-latitude`}
        label="Latitude"
        icon={MapPin}
        inputMode="decimal"
        placeholder="e.g. -1.3345"
        error={errors?.latitude?.message}
        registration={register(`${prefix}.latitude`)}
        required
      />
      <FormInput
        id={`${idPrefix}-longitude`}
        label="Longitude"
        icon={MapPin}
        inputMode="decimal"
        placeholder="e.g. 36.7312"
        error={errors?.longitude?.message}
        registration={register(`${prefix}.longitude`)}
        required
      />
      <FormInput
        id={`${idPrefix}-nearestLandmark`}
        label="Nearest landmark"
        icon={Building2}
        placeholder="e.g. Giraffe Centre"
        error={errors?.nearestLandmark?.message}
        registration={register(`${prefix}.nearestLandmark`)}
        className="sm:col-span-2"
        required
      />
    </div>
  );
}

interface SchoolLocationStepProps {
  register: UseFormRegister<OnboardingFormValues>;
  setValue: UseFormSetValue<OnboardingFormValues>;
  errors: FieldErrors<OnboardingFormValues>;
  control: Control<OnboardingFormValues>;
  clearErrors: UseFormClearErrors<OnboardingFormValues>;
  schoolType?: 'standalone' | 'multi-branch';
}

export function SchoolLocationStep({
  register,
  setValue,
  errors,
  control,
  clearErrors,
  schoolType = 'standalone',
}: SchoolLocationStepProps) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'branches',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-page/55 px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-deep">Structure mode</p>
          <p className="text-xs text-muted-foreground">
            {schoolType === 'standalone'
              ? 'Single campus school configuration.'
              : 'Multi-branch school configuration.'}
          </p>
        </div>
        <Controller
          control={control}
          name="schoolType"
          render={({ field }) => (
            <div className="flex items-center gap-1 rounded-lg bg-soft p-1">
              {[
                { value: 'standalone' as const, label: 'Standalone' },
                { value: 'multi-branch' as const, label: 'Multi-branch' },
              ].map((option) => {
                const active = field.value === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      field.onChange(option.value);
                      clearErrors(['schoolLocation', 'branches', 'schoolType']);
                      if (option.value === 'multi-branch' && fields.length === 0) {
                        append({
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
                        });
                      }
                    }}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                      active
                        ? 'bg-card text-deep shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        />
      </div>

      {schoolType === 'standalone' ? (
        <section className="space-y-6 rounded-xl border border-border bg-page/55 p-4 sm:p-5">
          <div>
            <h3 className="text-sm font-semibold text-deep">School location</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Enter the physical location, locale settings, and campus leadership.
            </p>
          </div>

          <LocationFields
            prefix="schoolLocation"
            idPrefix="loc"
            register={register}
            setValue={setValue}
            errors={errors.schoolLocation}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="loc-timezone" className="text-xs font-semibold text-deep">
                Timezone
              </Label>
              <Controller
                control={control}
                name="primaryBranchTimezone"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="loc-timezone" className="h-10 bg-card px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIMEZONES.map((tz) => (
                        <SelectItem key={tz} value={tz}>
                          {tz}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-currency" className="text-xs font-semibold text-deep">
                Currency
              </Label>
              <Controller
                control={control}
                name="primaryBranchCurrency"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="loc-currency" className="h-10 bg-card px-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((currency) => (
                        <SelectItem key={currency} value={currency}>
                          {currency}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-4">
            <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Campus administrator
            </h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="loc-admin-title" className="text-xs font-semibold text-deep">
                  Branch admin role
                </Label>
                <Controller
                  control={control}
                  name="primaryBranchAdminTitle"
                  render={({ field }) => (
                    <Select
                      value={field.value || 'UNSPECIFIED'}
                      onValueChange={(value) =>
                        field.onChange(value === 'UNSPECIFIED' ? '' : value)
                      }
                    >
                      <SelectTrigger id="loc-admin-title" className="h-10 bg-card px-3">
                        <SelectValue placeholder="Not specified" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UNSPECIFIED">Not specified</SelectItem>
                        {BRANCH_ADMIN_TITLES.filter((t) => t.value !== '').map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <FormInput
                id="loc-admin-name"
                label="Branch admin name"
                icon={UserRound}
                placeholder="e.g. Grace Njoroge"
                error={errors.primaryBranchAdminName?.message}
                registration={register('primaryBranchAdminName')}
                required
              />
              <FormInput
                id="loc-admin-email"
                label="Branch admin email"
                icon={Mail}
                type="email"
                placeholder="e.g. branch@savannah.ac.ke"
                error={errors.primaryBranchAdminEmail?.message}
                registration={register('primaryBranchAdminEmail')}
                required
              />
              <FormInput
                id="loc-admin-mobile"
                label="Branch admin mobile"
                icon={Phone}
                type="tel"
                placeholder="e.g. +254712345678"
                error={errors.primaryBranchAdminMobile?.message}
                registration={register('primaryBranchAdminMobile')}
                required
              />
            </div>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-deep">Branch locations</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Enter the address, coordinates, and administrator for each branch.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full whitespace-nowrap sm:w-auto"
              onClick={() => {
                append({
                  id: `branch-${fields.length + 1}`,
                  name: '',
                  code: `BR-${String(fields.length + 1).padStart(2, '0')}`,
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
                });
                clearErrors(['schoolType', 'branches']);
              }}
            >
              <Plus className="size-3.5" />
              Add branch
            </Button>
          </div>

          {errors.branches?.message ? (
            <p role="alert" className="text-xs font-medium text-error">
              {errors.branches.message}
            </p>
          ) : null}

          {fields.map((branch, index) => {
            const branchErrors = errors.branches?.[index];
            return (
              <div
                key={branch.id}
                className="space-y-4 rounded-xl border border-border bg-page/55 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Branch {index + 1}
                  </p>
                  {fields.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove branch ${index + 1}`}
                      className="text-destructive"
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="size-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInput
                    id={`branch-${index}-name`}
                    label="Branch name"
                    icon={Building2}
                    placeholder="e.g. Westlands Campus"
                    error={branchErrors?.name?.message}
                    registration={register(`branches.${index}.name`)}
                    required
                  />
                  <FormInput
                    id={`branch-${index}-code`}
                    label="Branch code"
                    icon={Building2}
                    placeholder={`BR-${String(index + 1).padStart(2, '0')}`}
                    error={branchErrors?.code?.message}
                    registration={register(`branches.${index}.code`)}
                  />
                </div>

                <LocationFields
                  prefix={`branches.${index}`}
                  idPrefix={`branch-${index}`}
                  register={register}
                  setValue={setValue}
                  errors={branchErrors}
                />

                <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`branch-${index}-admin-title`}
                      className="text-xs font-semibold text-deep"
                    >
                      Branch admin role
                    </Label>
                    <Controller
                      control={control}
                      name={`branches.${index}.branchAdminTitle`}
                      render={({ field }) => (
                        <Select
                          value={field.value || 'UNSPECIFIED'}
                          onValueChange={(value) =>
                            field.onChange(value === 'UNSPECIFIED' ? '' : value)
                          }
                        >
                          <SelectTrigger
                            id={`branch-${index}-admin-title`}
                            className="h-10 bg-card px-3"
                          >
                            <SelectValue placeholder="Not specified" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="UNSPECIFIED">Not specified</SelectItem>
                            {BRANCH_ADMIN_TITLES.filter((t) => t.value !== '').map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <FormInput
                    id={`branch-${index}-admin-name`}
                    label="Branch admin name"
                    icon={UserRound}
                    error={branchErrors?.branchAdminName?.message}
                    registration={register(`branches.${index}.branchAdminName`)}
                    required
                  />
                  <FormInput
                    id={`branch-${index}-admin-email`}
                    label="Branch admin email"
                    icon={Mail}
                    type="email"
                    error={branchErrors?.branchAdminEmail?.message}
                    registration={register(`branches.${index}.branchAdminEmail`)}
                    required
                  />
                  <FormInput
                    id={`branch-${index}-admin-mobile`}
                    label="Branch admin mobile"
                    icon={Phone}
                    type="tel"
                    error={branchErrors?.branchAdminMobile?.message}
                    registration={register(`branches.${index}.branchAdminMobile`)}
                    required
                  />
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
