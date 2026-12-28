import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Controller, useFieldArray, useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Building2,
  Check,
  Eye,
  FileCheck2,
  Globe,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  MapPinned,
  Pencil,
  Phone,
  Plus,
  Quote,
  RotateCcw,
  Save,
  School,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { UseDeviceLocationButton } from '@/components/common/UseDeviceLocationButton';
import { usePagination } from '@/hooks/use-pagination';
import { FormInput, FormTextarea } from '@/components/onboarding/FormField';
import { AddBranchDialog } from '@/components/schools/AddBranchDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { logAudit, updateBranch, updateTenant } from '@/lib/api';
import { TENANT_STATUS_LABEL } from '@/lib/format';
import {
  getSchoolApprovalByTenantId,
  SCHOOL_APPROVAL_STATUS_LABEL,
  SCHOOL_APPROVAL_STATUS_TONE,
} from '@/lib/school-approvals';
import {
  BRANCH_ADMIN_TITLES,
  extractBranchLocation,
  extractSchoolProfile,
  formatBranchAdminTitle,
  formatFileSize,
  readFileAsDataUrl,
  schoolInitials,
  type SchoolDocumentRecord,
} from '@/lib/school-profile';
import { cn } from '@/lib/utils';
import { schoolProfileSchema, type SchoolProfileFormValues } from '@/schemas/onboardingSchema';
import type { Branch, Profile, Tenant } from '@/types/types';

interface ProfileEditorProps {
  tenant: Tenant;
  branches: Branch[];
  profiles: Profile[];
  isPlatformAdmin: boolean;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}

const EDIT_NAV_SECTIONS = [
  { id: 'edit-identity', label: 'School information', icon: School },
  { id: 'edit-locations', label: 'Locations', icon: MapPin },
  { id: 'edit-documents', label: 'Documents', icon: FileCheck2 },
  { id: 'edit-contact', label: 'Contact', icon: Phone },
  { id: 'edit-ownership', label: 'Ownership & admin', icon: UserRound },
] as const;

function buildDefaultProfileValues(
  tenant: Tenant,
  branches: Branch[],
  profiles: Profile[]
): SchoolProfileFormValues {
  const snapshot = extractSchoolProfile(tenant, profiles);

  return {
    schoolName: tenant.name,
    schoolCode: snapshot.schoolCode,
    schoolSlug: tenant.slug,
    domain: tenant.domain ?? '',
    schoolNemisNo: snapshot.schoolNemisNo,
    schoolKraPin: snapshot.schoolKraPin,
    schoolMotto: snapshot.schoolMotto,
    visionStatement: snapshot.visionStatement,
    missionStatement: snapshot.missionStatement,
    officialPhone: snapshot.officialPhone,
    schoolEmail: snapshot.schoolEmail,
    website: snapshot.website,
    headOfficeAddress: snapshot.headOfficeAddress,
    schoolType: tenant.school_type === 'MULTI_BRANCH' ? 'multi-branch' : 'standalone',
    branches: branches.map((b) => {
      const loc = extractBranchLocation(b);
      return {
        id: b.id,
        name: b.name,
        code: b.code,
        county: loc.county,
        subCounty: loc.subCounty,
        ward: loc.ward,
        area: loc.area,
        latitude: loc.latitude,
        longitude: loc.longitude,
        nearestLandmark: loc.nearestLandmark,
        branchAdminTitle: loc.branchAdminTitle,
        branchAdminName: loc.branchAdminName,
        branchAdminEmail: loc.branchAdminEmail,
        branchAdminMobile: loc.branchAdminMobile,
        branchAdminAlternativeMobile: loc.branchAdminAlternativeMobile,
      };
    }),
    ownerships: snapshot.ownerships.map((owner) => ({
      id: owner.id,
      isPrimary: owner.isPrimary,
      ownershipType: owner.ownershipType,
      schoolAdminName: owner.schoolAdminName,
      schoolAdminEmail: owner.schoolAdminEmail,
      schoolAdminMobile: owner.schoolAdminMobile,
      alternativeMobile: owner.alternativeMobile,
    })),
  };
}

function SchoolCrest({
  logoUrl,
  schoolName,
  sizeClass = 'h-16 w-16 sm:h-20 sm:w-20 text-xl sm:text-2xl',
}: {
  logoUrl?: string;
  schoolName: string;
  sizeClass?: string;
}) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-on-forest/20 bg-on-forest/10 font-bold tracking-tight text-on-forest shadow-xs',
        sizeClass
      )}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={`${schoolName} logo`}
          className="h-full w-full bg-white object-contain p-1.5"
          referrerPolicy="no-referrer"
        />
      ) : (
        schoolInitials(schoolName)
      )}
    </span>
  );
}

function SchoolProfileEditor({
  tenant,
  branches,
  profiles,
  isPlatformAdmin,
  onCancel,
  onSaved,
}: ProfileEditorProps) {
  const initialSnapshot = extractSchoolProfile(tenant, profiles);
  const initialValues = buildDefaultProfileValues(tenant, branches, profiles);
  const location = useLocation();
  const navigate = useNavigate();

  const [logoDataUrl, setLogoDataUrl] = useState(initialSnapshot.logoDataUrl);
  const [logoError, setLogoError] = useState('');
  const [documents, setDocuments] = useState<SchoolDocumentRecord[]>(initialSnapshot.documents);
  const [mediaDirty, setMediaDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeSection, setActiveSection] = useState(
    () => location.hash.replace(/^#/, '') || 'edit-identity'
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = useForm<SchoolProfileFormValues>({
    resolver: zodResolver(schoolProfileSchema) as unknown as Resolver<SchoolProfileFormValues>,
    defaultValues: initialValues,
    mode: 'onBlur',
  });

  const { fields: branchFields } = useFieldArray({ control, name: 'branches' });
  const {
    fields: ownershipFields,
    append: appendOwnership,
    remove: removeOwnership,
  } = useFieldArray({ control, name: 'ownerships' });

  const watchedSchoolName = useWatch({ control, name: 'schoolName' });
  const watchedSchoolMotto = useWatch({ control, name: 'schoolMotto' });
  const hasUnsavedChanges = isDirty || mediaDirty;

  useEffect(() => {
    const hashId = location.hash.replace(/^#/, '');
    if (!hashId) return;
    const target = document.getElementById(hashId);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'start' });
    }
  }, [location.hash]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const elements = EDIT_NAV_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-180px 0px -55% 0px', threshold: 0.05 }
    );

    for (const el of elements) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  async function handleLogoSelect(file: File | undefined) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoError('Choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Logo image must be 2 MB or smaller.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLogoError('');
      setLogoDataUrl(dataUrl);
      setMediaDirty(true);
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'Unable to read logo image.');
    }
  }

  async function handleAddDocument(file: File | undefined) {
    if (!file) return;
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Upload a PDF, PNG, JPEG, or WebP file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Document size must be 5 MB or smaller.');
      return;
    }
    try {
      const url = file.size <= 512 * 1024 ? await readFileAsDataUrl(file) : '';
      const label = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setDocuments((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          key: `custom-${Date.now()}`,
          label: label || 'Supporting Document',
          originalName: file.name,
          mimeType: file.type,
          size: file.size,
          url,
        },
      ]);
      setMediaDirty(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read document.');
    }
  }

  function handleDiscard() {
    const resetSnap = extractSchoolProfile(tenant, profiles);
    reset(buildDefaultProfileValues(tenant, branches, profiles));
    setLogoDataUrl(resetSnap.logoDataUrl);
    setLogoError('');
    setDocuments(resetSnap.documents);
    setMediaDirty(false);
  }

  async function onSubmit(values: SchoolProfileFormValues) {
    const trimmedSlug = values.schoolSlug.trim().toLowerCase();
    const cleanedOwnerships = values.ownerships.map((owner, idx) => ({
      id: owner.id || `own-${idx + 1}`,
      isPrimary: Boolean(owner.isPrimary ?? idx === 0),
      ownershipType: owner.ownershipType,
      schoolAdminName: owner.schoolAdminName.trim(),
      schoolAdminEmail: owner.schoolAdminEmail.trim().toLowerCase(),
      schoolAdminMobile: owner.schoolAdminMobile.trim(),
      alternativeMobile: owner.alternativeMobile.trim(),
    }));

    const nextSettings: Record<string, unknown> = {
      ...(tenant.settings ?? {}),
      schoolCode: initialSnapshot.schoolCode,
      schoolNemisNo: values.schoolNemisNo.trim(),
      schoolKraPin: values.schoolKraPin.trim().toUpperCase(),
      schoolMotto: values.schoolMotto.trim(),
      visionStatement: values.visionStatement.trim(),
      missionStatement: values.missionStatement.trim(),
      officialPhone: values.officialPhone.trim(),
      schoolEmail: values.schoolEmail.trim().toLowerCase(),
      website: values.website.trim(),
      headOfficeAddress: values.headOfficeAddress.trim(),
      logoDataUrl: logoDataUrl.length <= 300_000 ? logoDataUrl : '',
      ownershipType: cleanedOwnerships[0]?.ownershipType || '',
      ownerships: cleanedOwnerships,
      documents: documents.map((d) => ({
        ...d,
        url: d.url.length <= 260_000 ? d.url : '',
      })),
    };

    const tenantPatch: Partial<Tenant> = {
      ...(isPlatformAdmin
        ? {
            name: values.schoolName.trim(),
            slug: trimmedSlug,
            domain: values.domain.trim().toLowerCase() || null,
          }
        : {}),
      settings: nextSettings,
    };

    const originalAddresses = new Map(branches.map((b) => [b.id, b.address]));

    setSaving(true);
    try {
      await updateTenant(tenant.id, tenantPatch);
      await Promise.all(
        values.branches.map((b) =>
          updateBranch(b.id, {
            name: b.name.trim() || 'Main Campus',
            address: {
              ...(originalAddresses.get(b.id) ?? {}),
              city: b.county.trim(),
              line1: b.nearestLandmark.trim(),
              county: b.county.trim(),
              subCounty: b.subCounty.trim(),
              ward: b.ward.trim(),
              area: b.area.trim(),
              latitude: b.latitude.trim(),
              longitude: b.longitude.trim(),
              nearestLandmark: b.nearestLandmark.trim(),
              branchAdminTitle: b.branchAdminTitle,
              branchAdminName: b.branchAdminName.trim(),
              branchAdminEmail: b.branchAdminEmail.trim().toLowerCase(),
              branchAdminMobile: b.branchAdminMobile.trim(),
              branchAdminAlternativeMobile: b.branchAdminAlternativeMobile.trim(),
            },
          })
        )
      );
      await logAudit({
        action: 'UPDATE',
        entity_type: 'Tenant',
        entity_id: tenant.id,
        old_values: { name: tenant.name, slug: tenant.slug },
        new_values: {
          name: isPlatformAdmin ? values.schoolName.trim() : tenant.name,
          schoolMotto: values.schoolMotto.trim(),
          branchesUpdated: values.branches.length,
        },
      });
      await onSaved();
      reset(values);
      setMediaDirty(false);
      toast.success('School profile updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the school profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Edit school profile header"
        className="sticky top-[4.25rem] z-20 isolate overflow-hidden rounded-2xl bg-gradient-to-br from-forest-dark via-forest to-forest-dark p-4 text-on-forest shadow-lg shadow-forest/10 md:top-[4.5rem] md:px-6 md:py-5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-28 h-64 w-64 rounded-full border border-on-forest/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 -top-20 h-44 w-44 rounded-full border border-on-forest/10"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <SchoolCrest
              logoUrl={logoDataUrl}
              schoolName={watchedSchoolName || tenant.name}
              sizeClass="h-12 w-12 sm:h-14 sm:w-14 text-base sm:text-lg"
            />
            <div className="min-w-0">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-on-forest/80 transition hover:text-on-forest"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to school profile
              </button>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-on-forest/80">
                <span className="font-semibold text-on-forest">Edit school profile</span>
                <span aria-hidden="true" className="text-on-forest/40">
                  ·
                </span>
                <span className="font-mono">{initialSnapshot.schoolCode}</span>
              </div>
              <h1 className="mt-0.5 truncate text-lg font-bold tracking-tight sm:text-2xl">
                {watchedSchoolName || tenant.name}
              </h1>
              <p className="mt-0.5 line-clamp-1 font-editorial text-xs italic text-on-forest/80 sm:text-sm">
                {watchedSchoolMotto ||
                  'Update institutional identity, locations, contact channels, and ownership records.'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              className="whitespace-nowrap rounded-xl border border-on-forest/25 bg-on-forest/10 text-on-forest hover:bg-on-forest/20 hover:text-on-forest"
            >
              Cancel editing
            </Button>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-[14.25rem]">
          <nav
            aria-label="School profile sections"
            className="paper-surface rounded-xl border border-border bg-card p-2.5"
          >
            <p className="px-2.5 pb-2 pt-1 text-xs font-semibold text-muted-foreground">
              Sections
            </p>
            <div className="flex gap-1 overflow-x-auto pb-1 lg:block lg:space-y-0.5 lg:pb-0">
              {EDIT_NAV_SECTIONS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={() => setActiveSection(item.id)}
                    className={cn(
                      'flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                      isActive
                        ? 'bg-mint font-semibold text-forest'
                        : 'text-foreground hover:bg-soft'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-forest' : 'text-muted-foreground'
                      )}
                    />
                    {item.label}
                  </a>
                );
              })}
            </div>
          </nav>
        </aside>

        <form className="min-w-0 space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
          <input type="hidden" {...register('schoolCode')} />
          <input type="hidden" {...register('schoolType')} />

          <Card
            id="edit-identity"
            className="paper-surface scroll-mt-60 border-border bg-card md:scroll-mt-[14.25rem]"
          >
            <CardContent className="space-y-6 p-6">
              <div className="border-b border-border pb-4">
                <h2 className="text-base font-semibold text-foreground">School information</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Basic institutional identity, motto, vision, and mission.
                </p>
              </div>

              <div className="flex flex-col items-center justify-center gap-2 border-b border-border pb-6">
                <div className="relative">
                  <label
                    htmlFor="profile-logo-upload"
                    title={logoDataUrl ? 'Change school logo' : 'Upload school logo'}
                    className="group relative flex h-28 w-28 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-input bg-soft/60 text-muted-foreground transition hover:border-primary hover:bg-soft hover:text-primary focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
                  >
                    {logoDataUrl ? (
                      <>
                        <img
                          src={logoDataUrl}
                          alt="School logo preview"
                          className="h-full w-full bg-white object-contain p-2"
                          referrerPolicy="no-referrer"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                        >
                          <Upload className="h-5 w-5" />
                        </span>
                      </>
                    ) : (
                      <ImagePlus className="h-7 w-7" aria-hidden="true" />
                    )}
                    <input
                      id="profile-logo-upload"
                      aria-label="Choose school logo"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handleLogoSelect(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {logoDataUrl ? (
                    <button
                      type="button"
                      aria-label="Remove logo"
                      title="Remove logo"
                      onClick={() => {
                        setLogoDataUrl('');
                        setMediaDirty(true);
                      }}
                      className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition hover:border-destructive/40 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {logoError ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {logoError}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput
                  id="edit-school-name"
                  label="School name"
                  icon={School}
                  readOnly={!isPlatformAdmin}
                  required={isPlatformAdmin}
                  error={errors.schoolName?.message}
                  registration={register('schoolName')}
                />
                <FormInput
                  id="edit-school-slug"
                  label="School slug"
                  icon={Building2}
                  readOnly={!isPlatformAdmin}
                  required
                  error={errors.schoolSlug?.message}
                  registration={register('schoolSlug')}
                />
                <FormInput
                  id="edit-school-nemis"
                  label="NEMIS number"
                  icon={ShieldCheck}
                  error={errors.schoolNemisNo?.message}
                  registration={register('schoolNemisNo')}
                />
                <FormInput
                  id="edit-school-kra"
                  label="KRA PIN"
                  icon={ShieldCheck}
                  error={errors.schoolKraPin?.message}
                  registration={register('schoolKraPin')}
                />
                <FormInput
                  id="edit-school-domain"
                  label="Custom domain"
                  icon={Globe}
                  readOnly={!isPlatformAdmin}
                  error={errors.domain?.message}
                  registration={register('domain')}
                />
                <FormInput
                  id="edit-school-motto"
                  label="School motto"
                  icon={Quote}
                  required
                  error={errors.schoolMotto?.message}
                  registration={register('schoolMotto')}
                />
                <div className="sm:col-span-2">
                  <FormTextarea
                    id="edit-vision"
                    label="Vision statement"
                    rows={3}
                    error={errors.visionStatement?.message}
                    registration={register('visionStatement')}
                  />
                </div>
                <div className="sm:col-span-2">
                  <FormTextarea
                    id="edit-mission"
                    label="Mission statement"
                    rows={3}
                    error={errors.missionStatement?.message}
                    registration={register('missionStatement')}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            id="edit-locations"
            className="paper-surface scroll-mt-60 border-border bg-card md:scroll-mt-[14.25rem]"
          >
            <CardContent className="space-y-5 p-6">
              <div className="border-b border-border pb-4">
                <h2 className="text-base font-semibold text-foreground">
                  {tenant.school_type === 'MULTI_BRANCH' ? 'School branches' : 'School location'}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Update campus addresses, coordinates, and branch administrator details.
                </p>
              </div>

              {branchFields.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No branches registered yet. Add a branch from the School directory or Organisation
                  page.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {branchFields.map((branch, idx) => {
                    const branchErrors = errors.branches?.[idx];
                    return (
                      <div key={branch.id} className="space-y-4 py-5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-foreground">
                            {branchFields.length > 1 ? `Branch ${idx + 1}` : 'Campus location'}
                          </h3>
                          <span className="font-mono text-xs tabular-nums text-muted-foreground">
                            {branch.code}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <FormInput
                              id={`edit-branch-name-${branch.id}`}
                              label="Branch name"
                              icon={Building2}
                              required
                              error={branchErrors?.name?.message}
                              registration={register(`branches.${idx}.name`)}
                            />
                          </div>
                          <FormInput
                            id={`edit-branch-county-${branch.id}`}
                            label="County"
                            icon={MapPinned}
                            error={branchErrors?.county?.message}
                            registration={register(`branches.${idx}.county`)}
                          />
                          <FormInput
                            id={`edit-branch-subcounty-${branch.id}`}
                            label="Sub county"
                            icon={MapPinned}
                            error={branchErrors?.subCounty?.message}
                            registration={register(`branches.${idx}.subCounty`)}
                          />
                          <FormInput
                            id={`edit-branch-ward-${branch.id}`}
                            label="Ward"
                            icon={MapPinned}
                            error={branchErrors?.ward?.message}
                            registration={register(`branches.${idx}.ward`)}
                          />
                          <FormInput
                            id={`edit-branch-area-${branch.id}`}
                            label="Area"
                            icon={MapPin}
                            error={branchErrors?.area?.message}
                            registration={register(`branches.${idx}.area`)}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 sm:col-span-2">
                            <span className="text-xs font-medium text-muted-foreground">
                              GPS coordinates
                            </span>
                            <UseDeviceLocationButton
                              disabled={saving}
                              onLocated={({ latitude, longitude }) => {
                                setValue(`branches.${idx}.latitude`, latitude, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                });
                                setValue(`branches.${idx}.longitude`, longitude, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                });
                              }}
                            />
                          </div>
                          <FormInput
                            id={`edit-branch-lat-${branch.id}`}
                            label="Latitude"
                            icon={MapPin}
                            inputMode="decimal"
                            error={branchErrors?.latitude?.message}
                            registration={register(`branches.${idx}.latitude`)}
                          />
                          <FormInput
                            id={`edit-branch-lng-${branch.id}`}
                            label="Longitude"
                            icon={MapPin}
                            inputMode="decimal"
                            error={branchErrors?.longitude?.message}
                            registration={register(`branches.${idx}.longitude`)}
                          />
                          <div className="sm:col-span-2">
                            <FormInput
                              id={`edit-branch-landmark-${branch.id}`}
                              label="Nearest landmark"
                              icon={MapPin}
                              error={branchErrors?.nearestLandmark?.message}
                              registration={register(`branches.${idx}.nearestLandmark`)}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 border-t border-border/70 pt-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label
                              htmlFor={`edit-branch-admin-title-${branch.id}`}
                              className="text-xs font-semibold text-deep"
                            >
                              Branch admin role
                            </Label>
                            <Controller
                              control={control}
                              name={`branches.${idx}.branchAdminTitle`}
                              render={({ field }) => (
                                <Select
                                  value={field.value || 'UNSPECIFIED'}
                                  onValueChange={(v) =>
                                    field.onChange(v === 'UNSPECIFIED' ? '' : v)
                                  }
                                >
                                  <SelectTrigger
                                    id={`edit-branch-admin-title-${branch.id}`}
                                    className="h-10 bg-card px-3"
                                  >
                                    <SelectValue placeholder="Not specified" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="UNSPECIFIED">Not specified</SelectItem>
                                    {BRANCH_ADMIN_TITLES.filter((t) => t.value !== '').map(
                                      (opt) => (
                                        <SelectItem key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </SelectItem>
                                      )
                                    )}
                                  </SelectContent>
                                </Select>
                              )}
                            />
                          </div>
                          <FormInput
                            id={`edit-branch-admin-name-${branch.id}`}
                            label="Branch admin name"
                            icon={UserRound}
                            error={branchErrors?.branchAdminName?.message}
                            registration={register(`branches.${idx}.branchAdminName`)}
                          />
                          <FormInput
                            id={`edit-branch-admin-email-${branch.id}`}
                            label="Branch admin email"
                            icon={Mail}
                            type="email"
                            error={branchErrors?.branchAdminEmail?.message}
                            registration={register(`branches.${idx}.branchAdminEmail`)}
                          />
                          <FormInput
                            id={`edit-branch-admin-mobile-${branch.id}`}
                            label="Branch admin mobile"
                            icon={Phone}
                            type="tel"
                            error={branchErrors?.branchAdminMobile?.message}
                            registration={register(`branches.${idx}.branchAdminMobile`)}
                          />
                          <FormInput
                            id={`edit-branch-admin-alt-${branch.id}`}
                            label="Alternative mobile (optional)"
                            icon={Phone}
                            type="tel"
                            error={branchErrors?.branchAdminAlternativeMobile?.message}
                            registration={register(`branches.${idx}.branchAdminAlternativeMobile`)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card
            id="edit-documents"
            className="paper-surface scroll-mt-60 border-border bg-card md:scroll-mt-[14.25rem]"
          >
            <CardContent className="space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">School documents</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Compliance certificates and registration records on file.
                  </p>
                </div>
                <label className="inline-flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition hover:bg-soft">
                  <Plus className="h-3.5 w-3.5" />
                  Add document
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      void handleAddDocument(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {documents.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No documents have been uploaded for this school yet.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{doc.label}</p>
                        <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                          {doc.originalName}
                          {doc.size ? ` · ${formatFileSize(doc.size)}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {doc.url ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              navigate('/documents/preview', {
                                state: { document: doc, backgroundLocation: location },
                              })
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${doc.label}`}
                          className="text-destructive"
                          onClick={() => {
                            setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
                            setMediaDirty(true);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card
            id="edit-contact"
            className="paper-surface scroll-mt-60 border-border bg-card md:scroll-mt-[14.25rem]"
          >
            <CardContent className="space-y-5 p-6">
              <div className="border-b border-border pb-4">
                <h2 className="text-base font-semibold text-foreground">Contact information</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Public communication channels and head office details.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput
                  id="edit-official-phone"
                  label="Official phone"
                  icon={Phone}
                  type="tel"
                  error={errors.officialPhone?.message}
                  registration={register('officialPhone')}
                />
                <FormInput
                  id="edit-school-email"
                  label="School email"
                  icon={Mail}
                  type="email"
                  error={errors.schoolEmail?.message}
                  registration={register('schoolEmail')}
                />
                <FormInput
                  id="edit-website"
                  label="Website"
                  icon={Globe}
                  type="url"
                  error={errors.website?.message}
                  registration={register('website')}
                />
                <FormInput
                  id="edit-head-office"
                  label="Head office address"
                  icon={MapPin}
                  error={errors.headOfficeAddress?.message}
                  registration={register('headOfficeAddress')}
                />
              </div>
            </CardContent>
          </Card>

          <Card
            id="edit-ownership"
            className="paper-surface scroll-mt-60 border-border bg-card md:scroll-mt-[14.25rem]"
          >
            <CardContent className="space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Ownership &amp; school administration
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    The first entry remains the primary administrator on file.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    appendOwnership({
                      id: crypto.randomUUID(),
                      isPrimary: false,
                      ownershipType: 'private',
                      schoolAdminName: '',
                      schoolAdminEmail: '',
                      schoolAdminMobile: '',
                      alternativeMobile: '',
                    });
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add record
                </Button>
              </div>

              <div className="divide-y divide-border">
                {ownershipFields.map((owner, index) => {
                  const ownerErrors = errors.ownerships?.[index];
                  return (
                    <div key={owner.id} className="space-y-4 py-5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          {index === 0 ? 'Primary school administrator' : `Owner / admin ${index + 1}`}
                        </h3>
                        {index > 0 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 text-destructive"
                            aria-label={`Remove owner record ${index + 1}`}
                            onClick={() => removeOwnership(index)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label
                            htmlFor={`edit-ownership-type-${owner.id}`}
                            className="text-xs font-semibold text-deep"
                          >
                            Ownership type
                          </Label>
                          <Controller
                            control={control}
                            name={`ownerships.${index}.ownershipType`}
                            render={({ field }) => (
                              <Select
                                value={field.value || 'UNSPECIFIED'}
                                onValueChange={(v) =>
                                  field.onChange(v === 'UNSPECIFIED' ? '' : v)
                                }
                              >
                                <SelectTrigger
                                  id={`edit-ownership-type-${owner.id}`}
                                  className="h-10 bg-card px-3"
                                >
                                  <SelectValue placeholder="Select ownership type" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="UNSPECIFIED">Unspecified</SelectItem>
                                  <SelectItem value="public">Public</SelectItem>
                                  <SelectItem value="private">Private</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                          />
                        </div>
                        <FormInput
                          id={`edit-owner-name-${owner.id}`}
                          label="Administrator name"
                          icon={UserRound}
                          error={ownerErrors?.schoolAdminName?.message}
                          registration={register(`ownerships.${index}.schoolAdminName`)}
                        />
                        <FormInput
                          id={`edit-owner-email-${owner.id}`}
                          label="Administrator email"
                          icon={Mail}
                          type="email"
                          error={ownerErrors?.schoolAdminEmail?.message}
                          registration={register(`ownerships.${index}.schoolAdminEmail`)}
                        />
                        <FormInput
                          id={`edit-owner-mobile-${owner.id}`}
                          label="Mobile number"
                          icon={Phone}
                          type="tel"
                          error={ownerErrors?.schoolAdminMobile?.message}
                          registration={register(`ownerships.${index}.schoolAdminMobile`)}
                        />
                        <FormInput
                          id={`edit-owner-alt-${owner.id}`}
                          label="Alternative mobile (optional)"
                          icon={Phone}
                          type="tel"
                          error={ownerErrors?.alternativeMobile?.message}
                          registration={register(`ownerships.${index}.alternativeMobile`)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <div
            role="status"
            aria-live="polite"
            className={cn(
              'sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border bg-card/95 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between',
              hasUnsavedChanges ? 'border-primary/40 shadow-md' : 'border-border'
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                  hasUnsavedChanges ? 'bg-mint text-forest' : 'bg-soft text-muted-foreground'
                )}
              >
                <Check className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {saving
                    ? 'Saving school profile…'
                    : hasUnsavedChanges
                      ? 'You have unsaved changes'
                      : 'School profile is up to date'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {hasUnsavedChanges
                    ? 'Save your edits or discard changes before leaving.'
                    : 'Edit any field above to update your school record.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!hasUnsavedChanges || saving}
                onClick={handleDiscard}
              >
                <RotateCcw className="h-4 w-4" />
                Discard
              </Button>
              <Button type="submit" disabled={!hasUnsavedChanges || saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SchoolProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { tenant, branches, profiles, loading, refresh, isPlatformAdmin, switchSchool, can } =
    useWorkspace();

  const requestedSchoolId = searchParams.get('schoolId');
  const isEditMode = searchParams.get('mode') === 'edit';
  const [switchingSchoolId, setSwitchingSchoolId] = useState<string | null>(null);
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const attemptedSwitchRef = useRef<string | null>(null);

  const needsSwitch = Boolean(
    isPlatformAdmin &&
      requestedSchoolId &&
      tenant &&
      requestedSchoolId !== tenant.id &&
      switchingSchoolId !== requestedSchoolId
  );

  useEffect(() => {
    if (!isPlatformAdmin || !requestedSchoolId || !tenant || requestedSchoolId === tenant.id) {
      return;
    }
    if (attemptedSwitchRef.current === requestedSchoolId) return;
    attemptedSwitchRef.current = requestedSchoolId;
    void switchSchool(requestedSchoolId).catch((error) => {
      toast.error(error instanceof Error ? error.message : 'Could not open that school profile.');
    });
  }, [isPlatformAdmin, requestedSchoolId, switchSchool, tenant]);

  async function handleSelectRequestedSchool() {
    if (!requestedSchoolId) return;
    setSwitchingSchoolId(requestedSchoolId);
    try {
      await switchSchool(requestedSchoolId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open that school profile.');
    } finally {
      setSwitchingSchoolId(null);
    }
  }

  function setMode(mode: 'view' | 'edit', hash = '') {
    const next = new URLSearchParams(searchParams);
    if (mode === 'edit') {
      next.set('mode', 'edit');
    } else {
      next.delete('mode');
    }
    if (hash) {
      const nextSearch = next.toString();
      navigate({
        pathname: location.pathname,
        search: nextSearch ? `?${nextSearch}` : '',
        hash,
      });
      return;
    }
    setSearchParams(next);
  }

  const locations = useMemo(
    () =>
      branches.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        currency: b.currency,
        isActive: b.is_active,
        ...extractBranchLocation(b),
      })),
    [branches]
  );
  const locationsPagination = usePagination(locations);

  if (!can('organization')) {
    return (
      <EmptyState
        title="Access restricted"
        description="You do not have permission to view the school profile."
      />
    );
  }

  if (loading || switchingSchoolId) {
    return <LoadingBlock label="Loading school profile" />;
  }

  if (!tenant) {
    return (
      <EmptyState
        title="No school profile assigned"
        description="Your workspace does not have an active school record yet."
        action={
          isPlatformAdmin ? (
            <Button asChild>
              <Link to="/onboard">
                <Plus className="h-4 w-4" />
                Onboard a school
              </Link>
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (needsSwitch) {
    return (
      <EmptyState
        title="Switch workspace to view this school"
        description="Load this school into your active support context to inspect or edit its profile."
        action={
          <Button onClick={() => void handleSelectRequestedSchool()}>
            <School className="h-4 w-4" />
            Load school profile
          </Button>
        }
      />
    );
  }

  if (isEditMode) {
    return (
      <SchoolProfileEditor
        key={`${tenant.id}-${tenant.updated_at}`}
        tenant={tenant}
        branches={branches}
        profiles={profiles}
        isPlatformAdmin={isPlatformAdmin}
        onCancel={() => setMode('view')}
        onSaved={async () => {
          await refresh();
          setMode('view');
        }}
      />
    );
  }

  const snapshot = extractSchoolProfile(tenant, profiles);
  const primaryOwnership = snapshot.ownerships[0];
  const structureLabel =
    tenant.school_type === 'MULTI_BRANCH' ? 'Multi-branch institution' : 'Standalone campus';
  const onboardingApproval = getSchoolApprovalByTenantId(tenant.id);
  const showApprovalBanner = Boolean(onboardingApproval && onboardingApproval.status !== 'APPROVED');

  return (
    <div className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-forest-dark via-forest to-forest-dark px-6 py-7 text-on-forest shadow-lg shadow-forest/10 md:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-36 h-80 w-80 rounded-full border border-on-forest/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-24 h-56 w-56 rounded-full border border-on-forest/10"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 items-start gap-4 sm:gap-5">
            <SchoolCrest logoUrl={snapshot.logoDataUrl} schoolName={tenant.name} />
            <div className="min-w-0">
              <p className="text-xs font-medium text-on-forest/80">
                School profile · {structureLabel} ·{' '}
                <span className="tabular-nums font-semibold text-on-forest">
                  {TENANT_STATUS_LABEL[tenant.status]}
                </span>
              </p>
              <h1 className="mt-1.5 max-w-2xl text-balance text-2xl font-bold tracking-tight sm:text-3xl">
                {tenant.name}
              </h1>
              {snapshot.schoolMotto ? (
                <p className="mt-1.5 max-w-2xl font-editorial text-sm italic text-on-forest/85">
                  {snapshot.schoolMotto}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-forest/80">
                <span className="font-mono">Code: {snapshot.schoolCode}</span>
                <span aria-hidden="true">·</span>
                <span>{tenant.slug}</span>
                {tenant.domain ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{tenant.domain}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isPlatformAdmin ? (
              <Button
                variant="ghost"
                asChild
                className="h-10 whitespace-nowrap rounded-xl border border-on-forest/25 bg-on-forest/10 px-4 text-on-forest hover:bg-on-forest/20 hover:text-on-forest"
              >
                <Link to="/schools">
                  <ArrowLeft className="h-4 w-4" />
                  Directory
                </Link>
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAddBranchOpen(true)}
              className="h-10 whitespace-nowrap rounded-xl border border-on-forest/25 bg-on-forest/10 px-4 text-on-forest hover:bg-on-forest/20 hover:text-on-forest"
            >
              <Plus className="h-4 w-4" />
              Add branch
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setMode('edit')}
              className="h-10 whitespace-nowrap rounded-xl px-4 font-semibold"
            >
              <Pencil className="h-4 w-4" />
              Edit school profile
            </Button>
          </div>
        </div>
      </section>

      {showApprovalBanner && onboardingApproval ? (
        <Card className="album-card rounded-2xl border-warning/35 bg-warning-soft/50">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={SCHOOL_APPROVAL_STATUS_LABEL[onboardingApproval.status]}
                  tone={SCHOOL_APPROVAL_STATUS_TONE[onboardingApproval.status]}
                />
                <span className="text-sm font-semibold text-foreground">
                  Onboarding approval workflow
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {onboardingApproval.rejection_reason
                  ? onboardingApproval.rejection_reason
                  : onboardingApproval.review_notes
                    ? onboardingApproval.review_notes
                    : 'This school workspace remains suspended until reviewed and approved by a platform super administrator.'}
              </p>
            </div>
            {isPlatformAdmin ? (
              <Button variant="outline" size="sm" asChild className="shrink-0">
                <Link to="/admin/school-approvals">
                  <ShieldCheck className="h-4 w-4" />
                  Open approval queue
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div
        aria-label="School profile summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            label: 'Campuses',
            value: String(locations.length),
            detail:
              locations.length === 1 ? '1 active campus' : `${locations.length} registered branches`,
            icon: Building2,
          },
          {
            label: 'Governance contacts',
            value: String(snapshot.ownerships.length),
            detail: primaryOwnership?.schoolAdminName || 'Administrator on record',
            icon: UserRound,
          },
          {
            label: 'Compliance files',
            value: String(snapshot.documents.length),
            detail:
              snapshot.documents.length === 0 ? 'None uploaded' : 'On institutional record',
            icon: FileCheck2,
          },
          {
            label: 'Ownership',
            value: primaryOwnership?.ownershipType
              ? `${primaryOwnership.ownershipType.charAt(0).toUpperCase()}${primaryOwnership.ownershipType.slice(1)}`
              : 'Unspecified',
            detail: tenant.school_type === 'MULTI_BRANCH' ? 'Multi-branch group' : 'Single campus',
            icon: ShieldCheck,
          },
        ].map((stat) => {
          const StatIcon = stat.icon;
          return (
            <Card key={stat.label} className="album-card rounded-2xl border-border/70 bg-card">
              <CardContent className="flex h-full flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <StatIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <p className="tabular tabular-nums text-xl font-bold tracking-tight text-foreground">
                  {stat.value}
                </p>
                <p className="mt-auto truncate text-xs text-muted-foreground">{stat.detail}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="album-card flex flex-col overflow-hidden rounded-2xl border-border/70 bg-card xl:col-span-8">
          <CardContent className="flex flex-1 flex-col p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Identity &amp; ethos</h2>
                <p className="text-sm text-muted-foreground">
                  Statutory identifiers, vision, and mission statements.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMode('edit', '#edit-identity')}
                className="text-primary hover:text-primary"
              >
                Update identity
              </Button>
            </div>

            <dl className="grid grid-cols-2 divide-y divide-border/60 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              {[
                { label: 'School code', value: snapshot.schoolCode, mono: true },
                { label: 'School slug', value: tenant.slug, mono: true },
                { label: 'NEMIS number', value: snapshot.schoolNemisNo, mono: false },
                { label: 'KRA PIN', value: snapshot.schoolKraPin, mono: true },
              ].map((item) => (
                <div key={item.label} className="px-6 py-4">
                  <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
                  <dd
                    className={cn(
                      'mt-1.5 break-all text-sm font-semibold text-foreground',
                      item.mono && 'font-mono text-xs sm:text-sm'
                    )}
                  >
                    {item.value || 'Not provided'}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="grid flex-1 grid-cols-1 divide-y divide-border/60 border-t border-border/60 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <article className="px-6 py-5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                  Vision statement
                </h3>
                <p className="mt-2.5 whitespace-pre-wrap font-editorial text-sm leading-6 text-foreground">
                  {snapshot.visionStatement || 'No vision statement recorded yet.'}
                </p>
              </article>
              <article className="px-6 py-5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                  Mission statement
                </h3>
                <p className="mt-2.5 whitespace-pre-wrap font-editorial text-sm leading-6 text-foreground">
                  {snapshot.missionStatement || 'No mission statement recorded yet.'}
                </p>
              </article>
            </div>
          </CardContent>
        </Card>

        <Card className="album-card flex flex-col overflow-hidden rounded-2xl border-border/70 bg-card xl:col-span-4">
          <CardContent className="flex flex-1 flex-col p-0">
            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Official contact channels
                </h2>
                <p className="text-sm text-muted-foreground">
                  Public lines and central office.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMode('edit', '#edit-contact')}
                className="shrink-0 text-primary hover:text-primary"
              >
                Update
              </Button>
            </div>
            <dl className="divide-y divide-border/60 px-6">
              <div className="flex items-start gap-3 py-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">Official phone</dt>
                  <dd className="mt-0.5 text-sm font-medium text-foreground tabular-nums">
                    {snapshot.officialPhone ? (
                      <a
                        href={`tel:${snapshot.officialPhone}`}
                        className="text-primary hover:underline"
                      >
                        {snapshot.officialPhone}
                      </a>
                    ) : (
                      <span className="font-normal text-muted-foreground">Not provided</span>
                    )}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">School email</dt>
                  <dd className="mt-0.5 break-all text-sm font-medium text-foreground">
                    {snapshot.schoolEmail ? (
                      <a
                        href={`mailto:${snapshot.schoolEmail}`}
                        className="text-primary hover:underline"
                      >
                        {snapshot.schoolEmail}
                      </a>
                    ) : (
                      <span className="font-normal text-muted-foreground">Not provided</span>
                    )}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">Website</dt>
                  <dd className="mt-0.5 break-all text-sm font-medium text-foreground">
                    {snapshot.website ? (
                      <a
                        href={snapshot.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        {snapshot.website}
                      </a>
                    ) : (
                      <span className="font-normal text-muted-foreground">Not provided</span>
                    )}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">Head office address</dt>
                  <dd className="mt-0.5 text-sm font-medium text-foreground">
                    {snapshot.headOfficeAddress || (
                      <span className="font-normal text-muted-foreground">Not provided</span>
                    )}
                  </dd>
                </div>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card className="album-card overflow-hidden rounded-2xl border-border/70 bg-card">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">Locations &amp; branches</h2>
              <p className="text-sm text-muted-foreground">
                Registered campus addresses, coordinates, and branch leadership.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setAddBranchOpen(true)}>
              <Plus className="h-4 w-4" />
              Add branch
            </Button>
          </div>

          {locations.length === 0 ? (
            <p className="px-6 py-8 text-sm text-muted-foreground">
              No campus locations recorded yet.
            </p>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/60 bg-soft/45 font-medium uppercase tracking-[0.12em] text-xs text-muted-foreground">
                      <th className="px-4 py-3.5">LOCATION</th>
                      <th className="px-3 py-3.5">COUNTY</th>
                      <th className="px-3 py-3.5">SUB COUNTY</th>
                      <th className="px-3 py-3.5">WARD</th>
                      <th className="px-3 py-3.5">NEAREST LANDMARK</th>
                      <th className="px-3 py-3.5">ADMIN NAME</th>
                      <th className="px-4 py-3.5">ADMIN CONTACT AND EMAIL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {locationsPagination.pageItems.map((loc) => (
                      <tr key={loc.id} className="transition-colors hover:bg-soft/35">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint/50 text-forest">
                              <Building2 className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div>
                              <p className="font-semibold text-foreground">{loc.name}</p>
                              <p className="text-xs text-muted-foreground">
                                <span className="font-mono">{loc.code}</span>
                                {loc.isActive ? '' : ' · Inactive'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-foreground">{loc.county || '—'}</td>
                        <td className="px-3 py-3.5 text-foreground">{loc.subCounty || '—'}</td>
                        <td className="px-3 py-3.5 text-foreground">{loc.ward || '—'}</td>
                        <td className="px-3 py-3.5 text-foreground">{loc.nearestLandmark || '—'}</td>
                        <td className="px-3 py-3.5">
                          {loc.branchAdminName ? (
                            <div>
                              <p className="font-semibold text-foreground">{loc.branchAdminName}</p>
                              <p className="text-muted-foreground">
                                {formatBranchAdminTitle(loc.branchAdminTitle) || 'Principal'}
                              </p>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {loc.branchAdminMobile || loc.branchAdminEmail ? (
                            <div className="space-y-0.5">
                              {loc.branchAdminMobile ? (
                                <p className="font-medium text-foreground tabular-nums">
                                  {loc.branchAdminMobile}
                                </p>
                              ) : null}
                              {loc.branchAdminAlternativeMobile ? (
                                <p className="text-muted-foreground tabular-nums">
                                  Alt: {loc.branchAdminAlternativeMobile}
                                </p>
                              ) : null}
                              {loc.branchAdminEmail ? (
                                <a
                                  href={`mailto:${loc.branchAdminEmail}`}
                                  className="text-primary hover:underline"
                                >
                                  {loc.branchAdminEmail}
                                </a>
                              ) : null}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-border/60 px-6 py-3">
                <TablePagination
                  page={locationsPagination.page}
                  pageSize={locationsPagination.pageSize}
                  totalItems={locationsPagination.totalItems}
                  onPageChange={locationsPagination.setPage}
                  onPageSizeChange={locationsPagination.setPageSize}
                  itemLabel="branches"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="album-card overflow-hidden rounded-2xl border-border/70 bg-card">
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Ownership &amp; administration
                </h2>
                <p className="text-sm text-muted-foreground">
                  Governance classification and administrator contacts.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMode('edit', '#edit-ownership')}
                className="shrink-0 text-primary hover:text-primary"
              >
                Update
              </Button>
            </div>

            <div className="divide-y divide-border/60">
              {snapshot.ownerships.map((owner, idx) => (
                <div key={owner.id} className="px-6 py-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {idx === 0 ? 'Primary administrator' : `Owner / admin ${idx + 1}`}
                    </p>
                    <span className="capitalize text-muted-foreground">
                      {owner.ownershipType || 'Unspecified'}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Name</dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {owner.schoolAdminName || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Email</dt>
                      <dd className="mt-0.5 break-all font-medium text-foreground">
                        {owner.schoolAdminEmail ? (
                          <a
                            href={`mailto:${owner.schoolAdminEmail}`}
                            className="text-primary hover:underline"
                          >
                            {owner.schoolAdminEmail}
                          </a>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Mobile</dt>
                      <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                        {owner.schoolAdminMobile ? (
                          <a
                            href={`tel:${owner.schoolAdminMobile}`}
                            className="text-primary hover:underline"
                          >
                            {owner.schoolAdminMobile}
                          </a>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Alternative mobile</dt>
                      <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                        {owner.alternativeMobile || '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="album-card overflow-hidden rounded-2xl border-border/70 bg-card">
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Compliance documents</h2>
                <p className="text-sm text-muted-foreground">
                  Certificates and approvals supplied for this institution.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMode('edit', '#edit-documents')}
                className="shrink-0 text-primary hover:text-primary"
              >
                Manage files
              </Button>
            </div>

            {snapshot.documents.length === 0 ? (
              <div className="px-6 py-8 text-center">
                <p className="text-sm text-muted-foreground">
                  No documents have been uploaded for this school yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {snapshot.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-3 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{doc.label}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                          {doc.originalName}
                          {doc.size ? ` · ${formatFileSize(doc.size)}` : ''}
                        </p>
                      </div>
                    </div>
                    {doc.url ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() =>
                          navigate('/documents/preview', {
                            state: { document: doc, backgroundLocation: location },
                          })
                        }
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </Button>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">Recorded on file</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AddBranchDialog
        open={addBranchOpen}
        onOpenChange={setAddBranchOpen}
        tenantId={tenant.id}
        schoolName={tenant.name}
        onCreated={refresh}
      />
    </div>
  );
}

export default SchoolProfilePage;
