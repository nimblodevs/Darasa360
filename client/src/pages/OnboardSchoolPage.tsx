import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch, type FieldPath, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { DocumentPreviewDialog } from '@/components/common/DocumentPreviewDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { PageContainer } from '@/components/common/PageContainer';
import { OnboardingSidebar } from '@/components/onboarding/OnboardingSidebar';
import { OnboardingSuccess } from '@/components/onboarding/OnboardingSuccess';
import { ProgressIndicator } from '@/components/onboarding/ProgressIndicator';
import { SchoolContactStep } from '@/components/onboarding/SchoolContactStep';
import { SchoolDocumentsStep } from '@/components/onboarding/SchoolDocumentsStep';
import { SchoolInformationStep } from '@/components/onboarding/SchoolInformationStep';
import { SchoolLocationStep } from '@/components/onboarding/SchoolLocationStep';
import { SchoolReviewStep } from '@/components/onboarding/SchoolReviewStep';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { onboardSchool } from '@/lib/api';
import { getDemoRequestById } from '@/lib/demo-requests';
import { createSchoolApproval } from '@/lib/school-approvals';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  generateSchoolCode,
  slugifySchoolName,
  splitFullName,
  type SchoolDocumentRecord,
} from '@/lib/school-profile';
import {
  defaultOnboardingValues,
  STEP_FIELDS,
  STEP_SCHEMAS,
  type OnboardingFormValues,
  type OnboardingOwnershipFormValue,
} from '@/schemas/onboardingSchema';
import type { OnboardSchoolResult, SchoolType } from '@/types/types';

const STEPS = [
  {
    id: 'identity',
    title: 'School information',
    description: 'Name, identifiers, structure, motto, vision, and mission.',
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
    description: 'How families and staff reach you, plus primary admin access.',
  },
  {
    id: 'review',
    title: 'Review and approval submission',
    description: 'Check everything before submitting the school for approval.',
  },
] as const;

interface DemoPrefillLocationState {
  demoRequest?: {
    id?: string;
    referenceCode?: string;
    schoolName?: string;
    adminName?: string;
    adminEmail?: string;
  };
  returnStep?: number;
}

export function SchoolOnboardingPage() {
  const { isPlatformAdmin, refresh } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const locationState = (location.state as DemoPrefillLocationState | null) ?? null;
  const stateDemoRequest = locationState?.demoRequest;
  const demoRequestId = searchParams.get('demoRequestId') || stateDemoRequest?.id || '';

  const demoPrefill = useMemo(() => {
    const stored = demoRequestId ? getDemoRequestById(demoRequestId) : null;
    const schoolName = (stored?.school_name || stateDemoRequest?.schoolName || '').trim();
    const adminName = (
      stored ? `${stored.first_name} ${stored.last_name}`.trim() : stateDemoRequest?.adminName || ''
    ).trim();
    const adminEmail = (stored?.email || stateDemoRequest?.adminEmail || '').trim();
    const referenceCode = stored?.reference_code || stateDemoRequest?.referenceCode;

    if (!schoolName && !adminName && !adminEmail) {
      return null;
    }

    return {
      id: stored?.id || demoRequestId || undefined,
      referenceCode,
      schoolName,
      adminName,
      adminEmail,
    };
  }, [demoRequestId, stateDemoRequest]);

  const initialOnboardingValues: OnboardingFormValues = demoPrefill
    ? {
        ...defaultOnboardingValues,
        schoolName: demoPrefill.schoolName || defaultOnboardingValues.schoolName,
        schoolSlug: demoPrefill.schoolName
          ? slugifySchoolName(demoPrefill.schoolName)
          : defaultOnboardingValues.schoolSlug,
        schoolEmail: demoPrefill.adminEmail || defaultOnboardingValues.schoolEmail,
        ownerships: defaultOnboardingValues.ownerships.map((owner, idx) =>
          idx === 0
            ? {
                ...owner,
                schoolAdminName: demoPrefill.adminName || owner.schoolAdminName,
                schoolAdminEmail: demoPrefill.adminEmail || owner.schoolAdminEmail,
              }
            : owner
        ),
      }
    : defaultOnboardingValues;

  const initialStep =
    typeof locationState?.returnStep === 'number'
      ? Math.min(Math.max(locationState.returnStep, 0), STEPS.length - 1)
      : 0;

  const [step, setStep] = useState(initialStep);
  const stepRef = useRef(initialStep);
  const [schoolCode, setSchoolCode] = useState(() =>
    demoPrefill?.schoolName ? generateSchoolCode(demoPrefill.schoolName) : ''
  );
  const [schoolCodeLoading, setSchoolCodeLoading] = useState(false);
  const [schoolCodeError, setSchoolCodeError] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [documents, setDocuments] = useState<Record<string, SchoolDocumentRecord>>({});
  const [previewDocument, setPreviewDocument] = useState<SchoolDocumentRecord | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [documentStepError, setDocumentStepError] = useState('');
  const [result, setResult] = useState<OnboardSchoolResult | null>(null);

  const stepResolver: Resolver<OnboardingFormValues> = async (
    formValues,
    context,
    options
  ) => {
    const schema = STEP_SCHEMAS[stepRef.current];
    const resolverFn = zodResolver(schema as never) as unknown as Resolver<OnboardingFormValues>;
    const resolved = await resolverFn(formValues, context, options);
    if (Object.keys(resolved.errors).length === 0) {
      return {
        values: { ...formValues, ...resolved.values },
        errors: {},
      };
    }
    return resolved;
  };

  const {
    register,
    handleSubmit,
    trigger,
    clearErrors,
    setValue,
    reset,
    control,
    formState: { errors, dirtyFields },
  } = useForm<OnboardingFormValues>({
    resolver: stepResolver,
    defaultValues: initialOnboardingValues,
    mode: 'onChange',
    reValidateMode: 'onChange',
  });

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  const appliedDemoKeyRef = useRef(
    demoPrefill
      ? `${demoPrefill.id ?? ''}|${demoPrefill.schoolName}|${demoPrefill.adminEmail}`
      : ''
  );

  useEffect(() => {
    if (!demoPrefill?.schoolName) return;
    const nextKey = `${demoPrefill.id ?? ''}|${demoPrefill.schoolName}|${demoPrefill.adminEmail}`;
    if (appliedDemoKeyRef.current === nextKey) return;
    appliedDemoKeyRef.current = nextKey;

    setValue('schoolName', demoPrefill.schoolName, { shouldDirty: false, shouldValidate: true });
    setValue('schoolSlug', slugifySchoolName(demoPrefill.schoolName), {
      shouldDirty: false,
      shouldValidate: true,
    });
    setSchoolCode(generateSchoolCode(demoPrefill.schoolName));
    setSchoolCodeError('');
    if (demoPrefill.adminEmail) {
      setValue('schoolEmail', demoPrefill.adminEmail, { shouldDirty: false });
      setValue('ownerships.0.schoolAdminEmail', demoPrefill.adminEmail, { shouldDirty: false });
    }
    if (demoPrefill.adminName) {
      setValue('ownerships.0.schoolAdminName', demoPrefill.adminName, { shouldDirty: false });
    }
  }, [demoPrefill, setValue]);

  const syncStep = (nextStep: number) => {
    const clamped = Math.min(Math.max(nextStep, 0), STEPS.length - 1);
    setStep(clamped);
  };

  const values = useWatch({ control });

  if (!isPlatformAdmin) {
    return (
      <EmptyState
        title="Platform administrator access required"
        description="Only platform administrators can onboard a new school workspace."
      />
    );
  }

  if (result) {
    return (
      <div className="py-4">
        <OnboardingSuccess
          result={result}
          ownerships={(values.ownerships ?? []) as OnboardingOwnershipFormValue[]}
          onReset={() => {
            setResult(null);
            setDocuments({});
            setPreviewDocument(null);
            setLogoPreview('');
            setSchoolCode('');
            setSchoolCodeError('');
            setSlugEdited(false);
            setDocumentStepError('');
            reset(defaultOnboardingValues);
            syncStep(0);
            if (demoRequestId || locationState?.demoRequest) {
              navigate('/onboard', { replace: true, state: null });
            }
          }}
        />
      </div>
    );
  }

  const goNext = async () => {
    if (step === 2) {
      const missingRequiredDocuments = [
        ['registrationCertificate', 'school registration certificate'],
        ['fireSafetyCertificate', 'fire safety certificate'],
      ]
        .filter(([field]) => !documents[field])
        .map(([, label]) => label);
      if (missingRequiredDocuments.length) {
        setDocumentStepError(
          `Upload the required ${missingRequiredDocuments.join(' and ')} to continue.`
        );
        return;
      }
      setDocumentStepError('');
      syncStep(3);
      return;
    }

    const fields = STEP_FIELDS[step] as readonly FieldPath<OnboardingFormValues>[];
    const valid = await trigger(fields, { shouldFocus: true });
    if (!valid) return;

    if (step === 0 && !schoolCode) {
      setSchoolCodeError(
        schoolCodeError || 'Wait for the school code to finish generating before continuing.'
      );
      return;
    }

    syncStep(step + 1);
  };

  const goBack = () => {
    syncStep(step - 1);
  };

  const onSubmit = async (submittedValues: OnboardingFormValues) => {
    if (step < STEPS.length - 1) {
      await goNext();
      return;
    }

    if (submitting) return;
    setSubmitting(true);

    try {
      const valid = await trigger(STEP_FIELDS[step] as readonly FieldPath<OnboardingFormValues>[], {
        shouldFocus: true,
      });
      if (!valid) {
        return;
      }

      const primaryOwnership = submittedValues.ownerships[0];
      const { firstName, lastName } = splitFullName(primaryOwnership.schoolAdminName);
      const isMultiBranch = submittedValues.schoolType === 'multi-branch';
      const mappedSchoolType: SchoolType = isMultiBranch ? 'MULTI_BRANCH' : 'STANDALONE';

      const mappedBranches = isMultiBranch
        ? submittedValues.branches.map((branch, idx) => ({
            name: branch.name.trim(),
            code: branch.code.trim() || `BR-${String(idx + 1).padStart(2, '0')}`,
            timezone: branch.timezone || 'Africa/Nairobi',
            currency: branch.currency || 'KES',
            address: {
              city: branch.county.trim(),
              line1: branch.nearestLandmark.trim(),
              county: branch.county.trim(),
              subCounty: branch.subCounty.trim(),
              ward: branch.ward.trim(),
              area: branch.area.trim(),
              latitude: branch.latitude.trim(),
              longitude: branch.longitude.trim(),
              nearestLandmark: branch.nearestLandmark.trim(),
              branchAdminTitle: branch.branchAdminTitle,
              branchAdminName: branch.branchAdminName.trim(),
              branchAdminEmail: branch.branchAdminEmail.trim(),
              branchAdminMobile: branch.branchAdminMobile.trim(),
              branchAdminAlternativeMobile: branch.branchAdminAlternativeMobile.trim(),
            },
          }))
        : [
            {
              name: `${submittedValues.schoolName.trim()} Main Campus`,
              code: 'MAIN',
              timezone: submittedValues.primaryBranchTimezone || 'Africa/Nairobi',
              currency: submittedValues.primaryBranchCurrency || 'KES',
              address: {
                city: submittedValues.schoolLocation.county.trim(),
                line1: submittedValues.schoolLocation.nearestLandmark.trim(),
                county: submittedValues.schoolLocation.county.trim(),
                subCounty: submittedValues.schoolLocation.subCounty.trim(),
                ward: submittedValues.schoolLocation.ward.trim(),
                area: submittedValues.schoolLocation.area.trim(),
                latitude: submittedValues.schoolLocation.latitude.trim(),
                longitude: submittedValues.schoolLocation.longitude.trim(),
                nearestLandmark: submittedValues.schoolLocation.nearestLandmark.trim(),
                branchAdminTitle: submittedValues.primaryBranchAdminTitle,
                branchAdminName: submittedValues.primaryBranchAdminName.trim(),
                branchAdminEmail: submittedValues.primaryBranchAdminEmail.trim(),
                branchAdminMobile: submittedValues.primaryBranchAdminMobile.trim(),
                branchAdminAlternativeMobile:
                  submittedValues.primaryBranchAdminAlternativeMobile.trim(),
              },
            },
          ];

      const effectiveSchoolName =
        demoPrefill?.schoolName?.trim() || submittedValues.schoolName.trim();

      const complianceDocs = Object.values(documents).filter((doc) => doc.key !== 'schoolLogo');

      const created = await onboardSchool({
        school: {
          name: effectiveSchoolName,
          slug: submittedValues.schoolSlug.trim(),
          domain: submittedValues.domain.trim() || null,
          status: 'SUSPENDED',
          school_type: mappedSchoolType,
          settings: {
            schoolCode,
            requestedStatus: submittedValues.status,
            approvalStatus: 'PENDING_APPROVAL',
            approvalSubmittedAt: new Date().toISOString(),
            schoolNemisNo: submittedValues.schoolNemisNo.trim(),
            schoolKraPin: submittedValues.schoolKraPin.trim(),
            schoolMotto: submittedValues.schoolMotto.trim(),
            visionStatement: submittedValues.visionStatement.trim(),
            missionStatement: submittedValues.missionStatement.trim(),
            officialPhone: submittedValues.officialPhone.trim(),
            schoolEmail: submittedValues.schoolEmail.trim(),
            website: submittedValues.website.trim(),
            headOfficeAddress: submittedValues.headOfficeAddress.trim(),
            logoDataUrl: logoPreview || documents.schoolLogo?.url || '',
            ownershipType: primaryOwnership.ownershipType,
            ownerships: submittedValues.ownerships.map((owner, idx) => ({
              id: owner.id || `own-${idx + 1}`,
              isPrimary: idx === 0,
              ownershipType: owner.ownershipType,
              schoolAdminName: owner.schoolAdminName.trim(),
              schoolAdminEmail: owner.schoolAdminEmail.trim(),
              schoolAdminMobile: owner.schoolAdminMobile.trim(),
              alternativeMobile: owner.alternativeMobile.trim(),
            })),
            documents: complianceDocs,
          },
        },
        branches: mappedBranches,
        admin: {
          first_name: firstName,
          last_name: lastName,
          email: primaryOwnership.schoolAdminEmail.trim(),
          password: submittedValues.adminPassword,
        },
      });

      const primaryCounty = isMultiBranch
        ? submittedValues.branches[0]?.county?.trim() || 'Multiple counties'
        : submittedValues.schoolLocation.county.trim();

      createSchoolApproval({
        tenantId: created.tenant_id,
        schoolName: created.tenant_name,
        schoolSlug: created.slug,
        schoolCode,
        schoolType: mappedSchoolType,
        ownershipType: primaryOwnership.ownershipType || undefined,
        requestedStatus: submittedValues.status,
        branchCount: created.branch_count,
        adminName: primaryOwnership.schoolAdminName.trim(),
        adminEmail: created.admin_email,
        officialPhone: submittedValues.officialPhone.trim(),
        schoolEmail: submittedValues.schoolEmail.trim(),
        county: primaryCounty,
        documentsCount: complianceDocs.length,
        documentNames: complianceDocs.map((doc) => doc.originalName),
        submittedBy: primaryOwnership.schoolAdminName.trim(),
      });

      await refresh();
      toast.success(`${created.tenant_name} submitted for onboarding approval.`);
      setResult(created);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to complete onboarding.');
    } finally {
      setSubmitting(false);
    }
  };

  const current = STEPS[step];
  const progress = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <PageContainer as="section" width="wide">
      <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm lg:grid lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        <OnboardingSidebar
          steps={STEPS}
          currentStep={step}
          progress={progress}
          onSelectStep={syncStep}
        />

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col">
          <div className="border-b border-line px-4 py-5 sm:px-8 sm:py-6">
            <ProgressIndicator currentStep={step} totalSteps={STEPS.length} />
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-deep sm:text-2xl">
              {current.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>
          </div>

          <div className="flex-1 px-4 py-5 sm:px-8 sm:py-6">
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
                demoRequest={
                  demoPrefill?.schoolName
                    ? {
                        referenceCode: demoPrefill.referenceCode,
                        schoolName: demoPrefill.schoolName,
                      }
                    : null
                }
              />
            ) : null}

            {step === 1 ? (
              <SchoolLocationStep
                register={register}
                setValue={setValue}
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
                onPreviewDocument={setPreviewDocument}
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
                control={control}
                onEditSection={syncStep}
                schoolCode={schoolCode}
                onPreviewDocument={setPreviewDocument}
              />
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-line px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <Button
              type="button"
              variant="outline"
              onClick={goBack}
              disabled={step === 0 || submitting}
              className="w-full whitespace-nowrap sm:w-auto"
            >
              <ArrowLeft className="size-4" />
              Back
            </Button>

            {step < STEPS.length - 1 ? (
              <Button
                type="button"
                onClick={() => void goNext()}
                className="w-full whitespace-nowrap sm:w-auto"
              >
                Continue
                <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={submitting}
                className="w-full whitespace-nowrap disabled:cursor-wait disabled:opacity-80 sm:w-auto"
              >
                {submitting ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Submitting…
                  </>
                ) : (
                  'Submit onboarding for approval'
                )}
              </Button>
            )}
          </div>
        </form>
      </div>

      <DocumentPreviewDialog
        open={Boolean(previewDocument)}
        document={previewDocument}
        onClose={() => setPreviewDocument(null)}
      />
    </PageContainer>
  );
}

export default SchoolOnboardingPage;
