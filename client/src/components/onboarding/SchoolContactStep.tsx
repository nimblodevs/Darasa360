import {
  Controller,
  type Control,
  type FieldErrors,
  type FieldNamesMarkedBoolean,
  type UseFormClearErrors,
  type UseFormRegister,
  useFieldArray,
  useWatch,
} from 'react-hook-form';
import { Globe, KeyRound, Mail, MapPin, Phone, Plus, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormInput } from '@/components/onboarding/FormField';
import type { OnboardingFormValues } from '@/schemas/onboardingSchema';

interface SchoolContactStepProps {
  register: UseFormRegister<OnboardingFormValues>;
  errors: FieldErrors<OnboardingFormValues>;
  dirtyFields?: Partial<Readonly<FieldNamesMarkedBoolean<OnboardingFormValues>>>;
  schoolType?: 'standalone' | 'multi-branch';
  control: Control<OnboardingFormValues>;
  clearErrors?: UseFormClearErrors<OnboardingFormValues>;
}

export function SchoolContactStep({
  register,
  errors,
  dirtyFields,
  schoolType = 'standalone',
  control,
  clearErrors,
}: SchoolContactStepProps) {
  const values = useWatch({ control });
  const { fields: ownershipFields, append, remove } = useFieldArray({
    control,
    name: 'ownerships',
  });

  const fieldSuccess = (name: keyof OnboardingFormValues) =>
    Boolean(dirtyFields?.[name] && values[name] && !errors[name]);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-deep">Official school channels</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput
            id="contact-official-phone"
            label="Official phone number"
            icon={Phone}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="e.g. +254711223344"
            error={errors.officialPhone?.message}
            success={fieldSuccess('officialPhone')}
            registration={register('officialPhone')}
            required
          />
          <FormInput
            id="contact-school-email"
            label="School email"
            icon={Mail}
            type="email"
            autoComplete="email"
            placeholder="e.g. info@savannah.ac.ke"
            error={errors.schoolEmail?.message}
            success={fieldSuccess('schoolEmail')}
            registration={register('schoolEmail')}
            required
          />
          <FormInput
            id="contact-website"
            label="Website (optional)"
            icon={Globe}
            type="url"
            autoComplete="url"
            placeholder="https://savannah.ac.ke"
            hint="Include http:// or https://"
            error={errors.website?.message}
            success={fieldSuccess('website')}
            registration={register('website')}
          />
          <FormInput
            id="contact-head-office"
            label={
              schoolType === 'multi-branch'
                ? 'Head office address (optional)'
                : 'Head office address (optional)'
            }
            icon={MapPin}
            autoComplete="street-address"
            placeholder="e.g. 14 Riverside Drive, Nairobi"
            error={errors.headOfficeAddress?.message}
            success={fieldSuccess('headOfficeAddress')}
            registration={register('headOfficeAddress')}
          />
        </div>
      </div>

      <section className="space-y-4 border-t border-border pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-deep">Ownership &amp; School Admin</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              The first entry provisions the primary school administrator account.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full whitespace-nowrap sm:w-auto"
            onClick={() => {
              append({
                id: `own-${ownershipFields.length + 1}`,
                isPrimary: false,
                ownershipType: 'private',
                schoolAdminName: '',
                schoolAdminEmail: '',
                schoolAdminMobile: '',
                alternativeMobile: '',
              });
              clearErrors?.('ownerships');
            }}
          >
            <Plus className="size-3.5" />
            Add owner / admin
          </Button>
        </div>

        <div className="space-y-4">
          {ownershipFields.map((owner, index) => {
            const ownerErrors = errors.ownerships?.[index];
            const isPrimary = index === 0;
            return (
              <section
                key={owner.id}
                className="space-y-4 rounded-xl border border-border bg-page/55 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {isPrimary ? 'Primary school admin' : `Additional owner / admin ${index}`}
                  </h4>
                  {!isPrimary ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ownership ${index + 1}`}
                      className="h-8 px-2 text-destructive"
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="size-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label
                      htmlFor={`contact-ownership-${index}`}
                      className="text-xs font-semibold text-deep"
                    >
                      Ownership type <span className="text-error">*</span>
                    </Label>
                    <Controller
                      control={control}
                      name={`ownerships.${index}.ownershipType`}
                      render={({ field }) => (
                        <Select
                          value={field.value || 'UNSPECIFIED'}
                          onValueChange={(value) =>
                            field.onChange(value === 'UNSPECIFIED' ? '' : value)
                          }
                        >
                          <SelectTrigger
                            id={`contact-ownership-${index}`}
                            className="h-10 bg-card px-3"
                          >
                            <SelectValue placeholder="Select ownership type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="UNSPECIFIED">Select ownership type</SelectItem>
                            <SelectItem value="public">Public</SelectItem>
                            <SelectItem value="private">Private</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {ownerErrors?.ownershipType?.message ? (
                      <p role="alert" className="text-xs font-medium text-error">
                        {ownerErrors.ownershipType.message}
                      </p>
                    ) : null}
                  </div>

                  <FormInput
                    id={`contact-admin-name-${index}`}
                    label={isPrimary ? 'Administrator full name' : 'Owner / admin name'}
                    icon={UserRound}
                    placeholder="e.g. James Kariuki"
                    error={ownerErrors?.schoolAdminName?.message}
                    registration={register(`ownerships.${index}.schoolAdminName`)}
                    required
                  />
                  <FormInput
                    id={`contact-admin-email-${index}`}
                    label={isPrimary ? 'Administrator email' : 'Owner / admin email'}
                    icon={Mail}
                    type="email"
                    placeholder="e.g. head@savannah.ac.ke"
                    error={ownerErrors?.schoolAdminEmail?.message}
                    registration={register(`ownerships.${index}.schoolAdminEmail`)}
                    required
                  />
                  <FormInput
                    id={`contact-admin-mobile-${index}`}
                    label={isPrimary ? 'Administrator mobile' : 'Owner / admin mobile'}
                    icon={Phone}
                    type="tel"
                    inputMode="tel"
                    placeholder="e.g. +254711223344"
                    error={ownerErrors?.schoolAdminMobile?.message}
                    registration={register(`ownerships.${index}.schoolAdminMobile`)}
                    required
                  />
                  <FormInput
                    id={`contact-admin-alt-${index}`}
                    label="Alternative mobile (optional)"
                    icon={Phone}
                    type="tel"
                    inputMode="tel"
                    error={ownerErrors?.alternativeMobile?.message}
                    registration={register(`ownerships.${index}.alternativeMobile`)}
                  />

                  {isPrimary ? (
                    <>
                      <FormInput
                        id="contact-admin-password"
                        label="Password"
                        icon={KeyRound}
                        type="password"
                        autoComplete="new-password"
                        maxLength={128}
                        placeholder="Minimum 8 characters"
                        hint="Minimum 8 characters."
                        error={errors.adminPassword?.message}
                        success={fieldSuccess('adminPassword')}
                        registration={register('adminPassword')}
                        required
                      />
                      <FormInput
                        id="contact-admin-confirm-password"
                        label="Confirm password"
                        icon={KeyRound}
                        type="password"
                        autoComplete="new-password"
                        maxLength={128}
                        placeholder="Repeat password"
                        error={errors.adminConfirmPassword?.message}
                        success={fieldSuccess('adminConfirmPassword')}
                        registration={register('adminConfirmPassword')}
                        required
                      />
                    </>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}
