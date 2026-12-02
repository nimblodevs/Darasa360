import { PageContainer } from "../../components/layout/PageContainer.jsx";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  FileCheck2,
  Fingerprint,
  MapPin,
  MapPinned,
  Pencil,
  Phone,
  Plus,
  Quote,
  School,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { getCurrentSchool, getSchool } from "../../lib/schoolApi.js";
import { formatSchoolName } from "../../lib/formatSchoolName.js";
import { schoolQueryKeys } from "../../lib/schoolQueryKeys.js";
import { useAuth } from "../../lib/useAuth.js";

function Detail({ label, value }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line/70 bg-page/60 p-4">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium text-deep">
        {value || "Not provided"}
      </dd>
    </div>
  );
}

function Section({ id, title, description, icon: Icon, children }) {
  return (
    <section
      id={id}
      className="space-y-5 rounded-3xl border border-line/80 bg-white p-5 shadow-[0_18px_50px_-40px_rgba(13,47,34,0.5)] sm:p-7"
    >
      <div className="flex items-start gap-3 border-b border-line/70 pb-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint/70 text-forest">
          <Icon aria-hidden="true" className="size-[18px]" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-deep">{title}</h2>
          <p className="mt-1 text-sm leading-5 text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function SchoolProfileViewPage({ schoolId: selectedSchoolId }) {
  const location = useLocation();
  const user = useAuth((state) => state.user);
  const isPlatformAdmin = user?.role === "SUPER_ADMIN" && !user.isImpersonated;
  const schoolId = selectedSchoolId || user?.schoolId;
  const {
    data: school,
    error: loadError,
    isPending: isLoading,
  } = useQuery({
    queryKey: isPlatformAdmin
      ? schoolQueryKeys.detail(schoolId)
      : schoolQueryKeys.current(user?.schoolId),
    queryFn: () => (isPlatformAdmin ? getSchool(schoolId) : getCurrentSchool()),
    enabled: Boolean(schoolId),
  });

  if (isLoading) return null;

  if (loadError || !school) {
    return (
      <section className="mx-auto max-w-3xl rounded-3xl border border-line/80 bg-white p-6 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-deep">
          School profile unavailable
        </h1>
        {!loadError ? (
          <p className="mt-2 text-sm text-muted">
            No school profile is assigned to this account.
          </p>
        ) : null}
      </section>
    );
  }

  const primaryOwnership = school.ownerships?.find(
    ({ isPrimary }) => isPrimary,
  );
  const primaryAdmin = school.primaryAdmin ?? {
    name: primaryOwnership?.schoolAdminName,
    email: primaryOwnership?.schoolAdminEmail,
    mobile: primaryOwnership?.schoolAdminMobile,
    alternativeMobile: primaryOwnership?.alternativeMobile,
  };
  const locations =
    school.schoolType === "multi-branch"
      ? school.branches || []
      : [
          {
            ...school.schoolLocation,
            name: formatSchoolName(school.schoolName),
            branchAdminName: primaryAdmin.name,
            branchAdminEmail: primaryAdmin.email,
            branchAdminMobile: primaryAdmin.mobile,
            branchAdminAlternativeMobile: primaryAdmin.alternativeMobile,
          },
        ];
  const initials = school.schoolName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  return (
    <PageContainer width="default" className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-sidebar text-white shadow-[0_25px_65px_-40px_rgba(13,47,34,0.8)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-80"
          style={{
            background:
              "radial-gradient(circle at 85% 10%, rgba(102,190,137,0.34), transparent 35%), radial-gradient(circle at 12% 110%, rgba(232,244,238,0.12), transparent 40%)",
          }}
        />
        <div className="flex flex-col gap-7 p-5 sm:p-8 md:flex-row md:items-end md:justify-between">
          <div className="flex items-start gap-4 sm:gap-5">
            <span className="grid size-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[1.6rem] border border-white/20 bg-white/10 text-2xl font-semibold tracking-tight text-mint-strong shadow-[0_18px_40px_-18px_rgba(0,0,0,0.6)] ring-4 ring-white/[0.06] sm:size-24 sm:rounded-[1.9rem] sm:text-3xl">
              {school.logoUrl ? (
                <img
                  src={school.logoUrl}
                  alt={`${formatSchoolName(school.schoolName)} logo`}
                  className="size-full bg-white object-contain p-1"
                />
              ) : (
                initials || <School aria-hidden="true" className="size-8" />
              )}
            </span>
            <div className="min-w-0 pt-1">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-mint-strong">
                <span className="size-1.5 rounded-full bg-mint-strong" />
                School profile
              </p>
              <h1 className="mt-3 break-words text-2xl font-semibold tracking-tight sm:text-4xl">
                {formatSchoolName(school.schoolName)}
              </h1>
              {school.schoolMotto ? (
                <p className="mt-2 max-w-xl text-sm italic text-white/70">
                  {school.schoolMotto}
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white/85">
                  <ShieldCheck
                    aria-hidden="true"
                    className="size-3.5 text-mint-strong"
                  />
                  {school.schoolType === "multi-branch"
                    ? "Multi-branch school"
                    : "Standalone school"}
                </span>
                <span className="rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white/85">
                  Code · {school.schoolCode}
                </span>
              </div>
            </div>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
            <Link
              to="/school/directory"
              state={{ openAddBranch: true }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-mint-strong px-4 text-sm font-bold text-forest shadow-[0_12px_28px_-14px_rgba(0,0,0,0.7)] transition hover:bg-white focus-visible:ring-4 focus-visible:ring-mint-strong/40 focus-visible:outline-none sm:w-auto"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add branches
            </Link>
            <Link
              to={
                isPlatformAdmin
                  ? `/school/profile?schoolId=${encodeURIComponent(school.id)}`
                  : "/school/profile"
              }
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-mint-strong focus-visible:outline-none sm:w-auto"
            >
              <Pencil aria-hidden="true" className="size-4" />
              Edit school
            </Link>
          </div>
        </div>
      </section>

      <section
        aria-label="School profile summary"
        className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            label: "Locations",
            value: locations.length,
            note:
              school.schoolType === "multi-branch"
                ? "Active campuses"
                : "School campus",
            icon: MapPinned,
          },
          {
            label: "Ownership records",
            value: school.ownerships?.length || 0,
            note: "On record",
            icon: UserRound,
          },
          {
            label: "Documents",
            value: school.documents?.length || 0,
            note: "Submitted for verification",
            icon: FileCheck2,
          },
          {
            label: "School structure",
            value: school.schoolType === "multi-branch" ? "Multi" : "Single",
            note:
              school.schoolType === "multi-branch"
                ? "Multiple locations"
                : "Standalone",
            icon: Building2,
          },
        ].map(({ label, value, note, icon: Icon }) => (
          <article
            key={label}
            className="group flex items-start gap-2.5 rounded-xl border border-line/70 bg-white p-3 shadow-[0_14px_36px_-30px_rgba(13,47,34,0.55)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_42px_-30px_rgba(13,47,34,0.45)]"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint/60 text-forest transition group-hover:bg-forest group-hover:text-on-forest">
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                {label}
              </p>
              <p className="mt-0.5 text-lg font-semibold leading-5 tracking-tight text-deep">
                {value}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-muted">{note}</p>
            </div>
          </article>
        ))}
      </section>

      <div className="space-y-5">
        <Section
          id="school-information"
          title="School information"
          description="Registration identity and public-facing details."
          icon={School}
        >
          <div className="overflow-hidden rounded-2xl border border-line/80 bg-page/45">
            <dl className="grid gap-px bg-line/60 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["School code", school.schoolCode, Fingerprint],
                ["School slug", school.schoolSlug, Building2],
                ["NEMIS number", school.schoolNemisNo, ShieldCheck],
                ["KRA PIN", school.schoolKraPin, ShieldCheck],
              ].map(([label, value, Icon]) => (
                <div
                  key={label}
                  className="group flex min-w-0 items-start gap-2.5 bg-white p-3.5 transition-colors hover:bg-mint/20 sm:p-4"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-page text-forest transition-colors group-hover:bg-white">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      {label}
                    </dt>
                    <dd className="mt-1 break-all text-xs font-semibold text-deep">
                      {value || "Not provided"}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <article className="relative overflow-hidden rounded-2xl border border-forest/10 bg-gradient-to-br from-mint/45 to-white p-4 sm:p-5">
              <Sparkles
                aria-hidden="true"
                className="absolute -right-2 -top-2 size-16 text-forest/[0.07]"
              />
              <div className="relative flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-white text-forest shadow-sm">
                  <Sparkles aria-hidden="true" className="size-4" />
                </span>
                <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-forest">
                  Our vision
                </h3>
              </div>
              <p className="relative mt-3 whitespace-pre-wrap text-sm leading-6 text-deep">
                {school.visionStatement || "No vision statement provided."}
              </p>
            </article>
            <article className="relative overflow-hidden rounded-2xl border border-line bg-page/55 p-4 sm:p-5">
              <Quote
                aria-hidden="true"
                className="absolute -right-2 -top-2 size-16 text-forest/[0.07]"
              />
              <div className="relative flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-white text-forest shadow-sm">
                  <Quote aria-hidden="true" className="size-4" />
                </span>
                <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-forest">
                  Our mission
                </h3>
              </div>
              <p className="relative mt-3 whitespace-pre-wrap text-sm leading-6 text-deep">
                {school.missionStatement || "No mission statement provided."}
              </p>
            </article>
          </div>
        </Section>

        <Section
          id="school-contact"
          title="Contact information"
          description="Official school communication channels."
          icon={Phone}
        >
          <dl className="grid gap-3 sm:grid-cols-2 md:hidden">
            <Detail
              label="Official phone"
              value={
                school.officialPhone ? (
                  <a
                    href={`tel:${school.officialPhone}`}
                    className="text-forest hover:text-accent"
                  >
                    {school.officialPhone}
                  </a>
                ) : null
              }
            />
            <Detail
              label="School email"
              value={
                school.schoolEmail ? (
                  <a
                    href={`mailto:${school.schoolEmail}`}
                    className="break-all text-forest hover:text-accent"
                  >
                    {school.schoolEmail}
                  </a>
                ) : null
              }
            />
            <Detail
              label="Website"
              value={
                school.website ? (
                  <a
                    href={school.website}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-forest hover:text-accent"
                  >
                    {school.website}
                  </a>
                ) : null
              }
            />
            <Detail
              label="Head office address"
              value={school.headOfficeAddress}
            />
          </dl>
          <div className="hidden overflow-x-auto rounded-2xl border border-line md:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead className="bg-page/70">
                <tr>
                  {[
                    "Official phone",
                    "School email",
                    "Website",
                    "Head office address",
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-muted"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                <tr className="bg-white transition-colors hover:bg-page/50">
                  <td className="px-4 py-3 text-xs text-deep">
                    {school.officialPhone ? (
                      <a
                        href={`tel:${school.officialPhone}`}
                        className="font-medium text-forest hover:text-accent"
                      >
                        {school.officialPhone}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-deep">
                    {school.schoolEmail ? (
                      <a
                        href={`mailto:${school.schoolEmail}`}
                        className="font-medium text-forest hover:text-accent"
                      >
                        {school.schoolEmail}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-deep">
                    {school.website ? (
                      <a
                        href={school.website}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-forest hover:text-accent"
                      >
                        {school.website}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-deep">
                    {school.headOfficeAddress || "—"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Section>
      </div>

      <div className="space-y-5">
        <Section
          id="school-locations"
          title="Locations"
          description="Campus locations and geographic details."
          icon={MapPinned}
        >
          <div className="space-y-3 md:hidden">
            {locations.map((loc, index) => (
              <article
                key={loc.id || `${loc.name}-${index}`}
                className="space-y-3 rounded-2xl border border-line/80 bg-page/55 p-4"
              >
                <div className="flex items-center gap-2">
                  <Building2
                    aria-hidden="true"
                    className="size-4 shrink-0 text-forest"
                  />
                  <h3 className="text-sm font-semibold text-deep">
                    {loc.name || `Location ${index + 1}`}
                  </h3>
                </div>
                <dl className="grid grid-cols-1 gap-2.5 text-xs min-[360px]:grid-cols-2">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      County
                    </dt>
                    <dd className="mt-0.5 font-medium text-deep">
                      {loc.county || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Sub county
                    </dt>
                    <dd className="mt-0.5 font-medium text-deep">
                      {loc.subCounty || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Ward
                    </dt>
                    <dd className="mt-0.5 font-medium text-deep">
                      {loc.ward || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Area
                    </dt>
                    <dd className="mt-0.5 font-medium text-deep">
                      {loc.area || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Coordinates
                    </dt>
                    <dd className="mt-0.5 break-words font-medium text-deep">
                      {loc.latitude || "—"}, {loc.longitude || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Nearest landmark
                    </dt>
                    <dd className="mt-0.5 break-words font-medium text-deep">
                      {loc.nearestLandmark || "—"}
                    </dd>
                  </div>
                  <div className="col-span-full border-t border-line/70 pt-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Administrator
                    </dt>
                    <dd className="mt-1 space-y-1 font-medium text-deep">
                      <p>
                        {loc.branchAdminName || "—"}
                        {loc.branchAdminTitle
                          ? ` (${
                              loc.branchAdminTitle === "HEAD_TEACHER"
                                ? "Head Teacher"
                                : loc.branchAdminTitle === "PRINCIPAL"
                                  ? "Principal"
                                  : "Branch Admin"
                            })`
                          : ""}
                      </p>
                      {loc.branchAdminMobile ? (
                        <a
                          href={`tel:${loc.branchAdminMobile}`}
                          className="block text-forest hover:text-accent"
                        >
                          {loc.branchAdminMobile}
                        </a>
                      ) : null}
                      {loc.branchAdminAlternativeMobile ? (
                        <a
                          href={`tel:${loc.branchAdminAlternativeMobile}`}
                          className="block text-forest hover:text-accent"
                        >
                          Alt: {loc.branchAdminAlternativeMobile}
                        </a>
                      ) : null}
                      {loc.branchAdminEmail ? (
                        <a
                          href={`mailto:${loc.branchAdminEmail}`}
                          className="block break-all text-forest hover:text-accent"
                        >
                          {loc.branchAdminEmail}
                        </a>
                      ) : null}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-2xl border border-line md:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead className="bg-page/70">
                <tr>
                  {[
                    "Location",
                    "County",
                    "Sub county",
                    "Ward",
                    "Area",
                    "Latitude",
                    "Longitude",
                    "Nearest landmark",
                    "Admin name",
                    "Admin contact and email",
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-muted"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {locations.map((location, index) => (
                  <tr
                    key={location.id || `${location.name}-${index}`}
                    className="bg-white transition-colors hover:bg-page/50"
                  >
                    <th
                      scope="row"
                      className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-deep"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Building2
                          aria-hidden="true"
                          className="size-4 shrink-0 text-forest"
                        />
                        {location.name || `Location ${index + 1}`}
                      </span>
                    </th>
                    {[
                      location.county,
                      location.subCounty,
                      location.ward,
                      location.area,
                      location.latitude,
                      location.longitude,
                      location.nearestLandmark,
                    ].map((value, cellIndex) => (
                      <td
                        key={`${location.id || index}-${cellIndex}`}
                        className="max-w-48 px-4 py-3 text-xs text-deep"
                      >
                        {value || "—"}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-xs font-semibold text-deep">
                      {location.branchAdminName ? (
                        <div>
                          <p>{location.branchAdminName}</p>
                          {location.branchAdminTitle ? (
                            <p className="mt-1 text-[11px] font-medium text-muted">
                              {location.branchAdminTitle === "HEAD_TEACHER"
                                ? "Head Teacher"
                                : location.branchAdminTitle === "PRINCIPAL"
                                  ? "Principal"
                                  : "Branch Admin"}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-deep">
                      {location.branchAdminName ||
                      location.branchAdminEmail ||
                      location.branchAdminMobile ||
                      location.branchAdminAlternativeMobile ? (
                        <div className="space-y-1">
                          {location.branchAdminMobile ? (
                            <a
                              href={`tel:${location.branchAdminMobile}`}
                              className="block text-forest hover:text-accent"
                            >
                              {location.branchAdminMobile}
                            </a>
                          ) : null}
                          {location.branchAdminAlternativeMobile ? (
                            <a
                              href={`tel:${location.branchAdminAlternativeMobile}`}
                              className="block text-forest hover:text-accent"
                            >
                              Alt: {location.branchAdminAlternativeMobile}
                            </a>
                          ) : null}
                          {location.branchAdminEmail ? (
                            <a
                              href={`mailto:${location.branchAdminEmail}`}
                              className="block text-forest hover:text-accent"
                            >
                              {location.branchAdminEmail}
                            </a>
                          ) : null}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section
          id="school-ownership"
          title="Ownership and school administration"
          description="Ownership type and administrator contacts recorded during onboarding."
          icon={UserRound}
        >
          {school.ownerships?.length ? (
            <>
              <div className="space-y-3 md:hidden">
                {school.ownerships.map((owner, index) => (
                  <article
                    key={owner.id || owner.schoolAdminEmail || index}
                    className="space-y-2.5 rounded-2xl border border-line/80 bg-page/55 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-deep">
                        {index === 0
                          ? "Primary admin"
                          : `Owner / admin ${index + 1}`}
                      </h3>
                      <span className="rounded-full bg-mint/60 px-2.5 py-1 text-[10px] font-semibold capitalize text-forest">
                        {owner.ownershipType || "Unspecified"}
                      </span>
                    </div>
                    <dl className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Administrator
                        </dt>
                        <dd className="mt-0.5 font-medium text-deep">
                          {owner.schoolAdminName || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Email
                        </dt>
                        <dd className="mt-0.5 break-all font-medium text-deep">
                          {owner.schoolAdminEmail || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Mobile
                        </dt>
                        <dd className="mt-0.5 font-medium text-deep">
                          {owner.schoolAdminMobile || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Alternative mobile
                        </dt>
                        <dd className="mt-0.5 font-medium text-deep">
                          {owner.alternativeMobile || "—"}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto rounded-2xl border border-line md:block">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead className="bg-page/70">
                    <tr>
                      {[
                        "Role",
                        "Ownership type",
                        "Administrator",
                        "Email",
                        "Mobile",
                        "Alternative mobile",
                      ].map((label) => (
                        <th
                          key={label}
                          scope="col"
                          className="whitespace-nowrap px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-muted"
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {school.ownerships.map((owner, index) => (
                      <tr
                        key={owner.id || owner.schoolAdminEmail}
                        className="bg-white transition-colors hover:bg-page/50"
                      >
                        <th
                          scope="row"
                          className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-deep"
                        >
                          {index === 0
                            ? "Primary admin"
                            : `Owner / admin ${index + 1}`}
                        </th>
                        <td className="px-4 py-3 text-xs capitalize text-deep">
                          {owner.ownershipType || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-deep">
                          {owner.schoolAdminName || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-deep">
                          {owner.schoolAdminEmail || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-deep">
                          {owner.schoolAdminMobile || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-deep">
                          {owner.alternativeMobile || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              No ownership details are available.
            </p>
          )}
        </Section>
      </div>

      <Section
        id="school-documents"
        title="School documents"
        description="Documents supplied during school onboarding."
        icon={FileCheck2}
      >
        {school.documents?.length ? (
          <div className="divide-y divide-line rounded-2xl border border-line bg-page/50 px-4">
            {school.documents.map((document) => (
              <div
                key={document.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-deep">
                    {document.label}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted">
                    {document.originalName}
                  </p>
                </div>
                {document.url ? (
                  <Link
                    to="/documents/preview"
                    state={{ backgroundLocation: location, document }}
                    className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-forest transition hover:border-mint-strong hover:bg-mint/40 focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none sm:h-9 sm:min-h-0 sm:w-auto"
                  >
                    Preview document
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-line bg-page/50 px-4 py-6 text-center text-sm text-muted">
            No documents have been uploaded for this school.
          </p>
        )}
      </Section>
    </PageContainer>
  );
}
