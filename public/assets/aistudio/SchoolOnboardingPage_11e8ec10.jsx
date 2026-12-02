import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, LoaderCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { ProgressIndicator } from '../../components/onboarding/ProgressIndicator.jsx';
import { SchoolInformationStep } from '../../components/onboarding/SchoolInformationStep.jsx';
import { SchoolLocationStep } from '../../components/onboarding/SchoolLocationStep.jsx';
import { SchoolDocumentsStep } from '../../components/onboarding/SchoolDocumentsStep.jsx';
import { SchoolContactStep } from '../../components/onboarding/SchoolContactStep.jsx';
import { SchoolReviewStep } from '../../components/onboarding/SchoolReviewStep.jsx';
import {
  defaultOnboardingValues,
  STEP_FIELDS,
  STEP_SCHEMAS,
} from '../../schemas/onboardingSchema.js';
import { createSchool } from '../../lib/schoolApi.js';
import { notifyError } from '../../lib/notifications.js';

const STEPS = [
  {
    id: 'identity',
    title: 'School information',
    description: 'Name, school and NEMIS codes, motto, vision, and mission.',
  },
  {
    id: 'location',
    title: 'Location details',
    description: 'Provide the school location or details for each branch.',
  },
  {
    id: 'documents',
    title: 'School documents',
    description: 'Upload your registration and safety certificates.',
  },
  {
    id: 'contact',
    title: 'Contact information',
    description: 'How families and staff can reach you.',
  },
  {
    id: 'review',
    title: 'Review and confirmation',
    description: 'Check everything before you finish.',
  },
];

export function SchoolOnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [schoolCode, setSchoolCode] = useState('');
  const [schoolCodeLoading, setSchoolCodeLoading] = useState(false);
  const [schoolCodeError, setSchoolCodeError] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [documents, setDocuments] = useState({});
  const [logoPreview, setLogoPreview] = useState('');
  const [documentStepError, setDocumentStepError] = useState('');
  const {
    register,
    handleSubmit,
    trigger,
    clearErrors,
    setValue,
    control,
    formState: { errors, dirtyFields },
  } = useForm({
    resolver: async (values, context, options) =>
      zodResolver(STEP_SCHEMAS[step])(values, context, options),
    defaultValues: defaultOnboardingValues,
    mode: 'onChange',
    reValidateMode: 'onChange',
  });

  const syncStep = (nextStep) => {
    setStep(nextStep);
  };

  const values = useWatch({ control });

  const goNext = async () => {
    if (step === 2) {
      const missingRequiredDocuments = [
        ['registrationCertificate', 'school registration certificate'],
        ['fireSafetyCertificate', 'fire safety certificate'],
      ]
        .filter(([field]) => !documents[field])
        .map(([, label]) => label);
      if (missingRequiredDocuments.length) {
        const message = `Upload the required ${missingRequiredDocuments.join(' and ')} to continue.`;
        setDocumentStepError(message);
        return;
      }
      setDocumentStepError('');
      syncStep(3);
      return;
    }
    const valid = await trigger(STEP_FIELDS[step], { shouldFocus: true });
    if (!valid) return;
    if (step === 0 && !schoolCode) {
      const message =
        schoolCodeError ||
        'Wait for the school code to finish generating before continuing.';
      setSchoolCodeError(message);
      return;
    }
    syncStep(Math.min(step + 1, STEPS.length - 1));
  };

  const goBack = () => {
    syncStep(Math.max(step - 1, 0));
  };

  const onSubmit = async (submittedValues, event) => {
    if (step < STEPS.length - 1) {
      event?.preventDefault?.();
      await goNext();
      return;
    }

    if (submitting) return;

    setSubmitting(true);
    const valid = await trigger(STEP_FIELDS[step], { shouldFocus: true });
    if (!valid) {
      setSubmitting(false);
      return;
    }

    const primaryOwnership = submittedValues.ownerships[0];
    const requestedPrimaryAdmin = {
      name: primaryOwnership.schoolAdminName,
      email: primaryOwnership.schoolAdminEmail,
      mobile: primaryOwnership.schoolAdminMobile,
      alternativeMobile: primaryOwnership.alternativeMobile,
    };
    try {
      const result = await createSchool(
        { ...submittedValues, schoolCode },
        documents,
      );
      if (result.requiresEmailVerification) {
        navigate(
          `/auth/verify-otp?purpose=email_verification&email=${encodeURIComponent(result.verificationEmail)}`,
          {
            replace: true,
            state: {
              authFeedback: {
                type: 'success',
                message:
                  'Your school setup is complete. Verify your admin email before signing in.',
              },
            },
          },
        );
        return;
      }

      const createdSchool = result.school;
      const primaryAdmin = createdSchool.primaryAdmin || requestedPrimaryAdmin;
      navigate('/overview', {
        replace: true,
        state: { school: createdSchool, primaryAdmin },
      });
    } catch (error) {
      notifyError(error);
    } finally {
      setSubmitting(false);
    }
  };

  const current = STEPS[step];

  return (
    <section className="flex justify-center">
      <div className="w-full max-w-4xl">
        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_18px_50px_-28px_rgba(13,47,34,0.35)]">
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="border-b border-line px-4 py-5 sm:px-8 sm:py-6">
              <ProgressIndicator currentStep={step} totalSteps={STEPS.length} />
              <h2 className="mt-5 text-xl font-semibold tracking-tight text-deep sm:text-2xl">
                {current.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{current.description}</p>
            </div>

            <div className="px-4 py-5 sm:px-8 sm:py-6">
              {step === 0 ? (
                <SchoolInformationStep
                  register={register}
                  documents={documents}
                  setDocuments={setDocuments}
                  logoPreview={logoPreview}
                  setLogoPreview={setLogoPreview}
                  errors={errors}
                  dirtyFields={dirtyFields}
                  setValue={setValue}
                  control={control}
                  schoolCode={schoolCode}
                  setSchoolCode={setSchoolCode}
                  schoolCodeLoading={schoolCodeLoading}
                  setSchoolCodeLoading={setSchoolCodeLoading}
                  schoolCodeError={schoolCodeError}
                  setSchoolCodeError={setSchoolCodeError}
                  slugEdited={slugEdited}
                  setSlugEdited={setSlugEdited}
                />
              ) : null}

              {step === 1 ? (
                <SchoolLocationStep
                  register={register}
                  errors={errors}
                  control={control}
                  clearErrors={clearErrors}
                  schoolType={values.schoolType}
                />
              ) : null}

              {step === 2 ? (
                <SchoolDocumentsStep
                  documents={documents}
                  setDocuments={setDocuments}
                  requiredError={documentStepError}
                />
              ) : null}

              {step === 3 ? (
                <SchoolContactStep
                  register={register}
                  errors={errors}
                  dirtyFields={dirtyFields}
                  schoolType={values.schoolType}
                  control={control}
                  clearErrors={clearErrors}
                />
              ) : null}

              {step === 4 ? (
                <SchoolReviewStep
                  values={values}
                  documents={documents}
                  errors={errors}
                  register={register}
                  onEditSection={syncStep}
                  schoolCode={schoolCode}
                />
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-line px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <Button
                type="button"
                variant="outline"
                onClick={goBack}
                disabled={step === 0 || submitting}
                className="w-full sm:w-auto"
              >
                <ArrowLeft className="size-4" />
                Back
              </Button>

              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={goNext} className="w-full sm:w-auto">
                  Continue
                  <ArrowRight className="size-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full disabled:cursor-wait disabled:opacity-80 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" />
                      Submitting…
                    </>
                  ) : (
                    'Submit onboarding'
                  )}
                </Button>
              )}
            </div>
          </form>
        </div>

      </div>
    </section>
  );
}
