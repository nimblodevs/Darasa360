import { CalendarDays, Check, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { FormEvent } from 'react';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, LoadingBlock } from '@/components/common/EmptyState';
import { PageHeader, SectionHeading } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TablePagination } from '@/components/common/TablePagination';
import { SchoolCalendarSection, getTodayIsoDate } from '@/components/calendar/SchoolCalendarSection';
import { usePagination } from '@/hooks/use-pagination';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FloatingInput } from '@/components/ui/floating-input';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import * as api from '@/lib/api';
import {
  createAcademicTerm,
  createAcademicYear,
  deleteAcademicTerm,
  deleteAcademicYear,
  fetchAcademicTerms,
  fetchAcademicYears,
  fetchEnrollments,
  logAudit,
  setCurrentAcademicYear,
  setCurrentTerm,
  updateAcademicTerm,
  updateAcademicYear,
} from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { AcademicTerm, AcademicYear, Enrollment, SchoolCalendarEvent } from '@/types/types';

interface YearForm {
  name: string;
  start_date: string;
  end_date: string;
}

interface TermForm {
  academic_year_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

const EMPTY_YEAR_FORM: YearForm = { name: '', start_date: '', end_date: '' };
const EMPTY_TERM_FORM: TermForm = { academic_year_id: '', name: '', start_date: '', end_date: '' };

type DeleteTarget = { kind: 'year' | 'term'; id: string; name: string };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatTermWeeks(startDate: string, endDate: string): string {
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '—';
  const days = Math.round((end - start) / 86_400_000) + 1;
  const weeks = Math.max(1, Math.round(days / 7));
  return `${weeks} wk${weeks === 1 ? '' : 's'}`;
}

export default function CalendarPage() {
  const { tenant, currentBranchId, isAdmin, isPlatformAdmin, canAction } = useWorkspace();

  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<SchoolCalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [termYearFilter, setTermYearFilter] = useState<string>('all');
  const [termSearch, setTermSearch] = useState<string>('');

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const [monthKey, setMonthKey] = useState<string>(() => todayIso.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const [yearDialogOpen, setYearDialogOpen] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYear | null>(null);
  const [yearForm, setYearForm] = useState<YearForm>(EMPTY_YEAR_FORM);
  const [yearSaving, setYearSaving] = useState(false);

  const [termDialogOpen, setTermDialogOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<AcademicTerm | null>(null);
  const [termForm, setTermForm] = useState<TermForm>(EMPTY_TERM_FORM);
  const [termSaving, setTermSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManageCalendar =
    isAdmin || isPlatformAdmin || (typeof canAction === 'function' ? canAction('calendar', 'add') : true);

  const tenantId = tenant?.id;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const fetchEvents =
        typeof api.fetchSchoolCalendarEvents === 'function'
          ? api.fetchSchoolCalendarEvents(tenantId)
          : Promise.resolve([]);
      const [nextYears, nextTerms, nextEnrollments, nextEvents] = await Promise.all([
        fetchAcademicYears(),
        fetchAcademicTerms(),
        fetchEnrollments(),
        fetchEvents,
      ]);
      setYears(nextYears);
      setTerms(nextTerms);
      setEnrollments(nextEnrollments);
      setCalendarEvents(nextEvents);
    } catch (error) {
      setLoadError(errorMessage(error, 'Unable to load the academic calendar.'));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const yearById = useMemo(() => {
    const map = new Map<string, AcademicYear>();
    years.forEach((year) => map.set(year.id, year));
    return map;
  }, [years]);

  const sortedYears = useMemo(
    () => [...years].sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [years]
  );

  const currentYear = useMemo(() => years.find((year) => year.is_current) ?? null, [years]);
  const currentTerm = useMemo(() => terms.find((term) => term.is_current) ?? null, [terms]);

  const yearsPagination = usePagination(sortedYears);

  const sortedFilteredTerms = useMemo(() => {
    const query = termSearch.trim().toLowerCase();
    const visible = terms.filter((term) => {
      if (termYearFilter !== 'all' && term.academic_year_id !== termYearFilter) return false;
      if (!query) return true;
      const yearName = yearById.get(term.academic_year_id)?.name ?? '';
      return (
        term.name.toLowerCase().includes(query) || yearName.toLowerCase().includes(query)
      );
    });
    return [...visible].sort((a, b) => {
      const aYearStart = yearById.get(a.academic_year_id)?.start_date ?? '';
      const bYearStart = yearById.get(b.academic_year_id)?.start_date ?? '';
      const yearCmp = bYearStart.localeCompare(aYearStart);
      if (yearCmp !== 0) return yearCmp;
      return a.start_date.localeCompare(b.start_date);
    });
  }, [terms, termYearFilter, termSearch, yearById]);

  const termsPagination = usePagination(sortedFilteredTerms);

  const termGroups = useMemo(() => {
    const grouped = new Map<string, AcademicTerm[]>();
    termsPagination.pageItems.forEach((term) => {
      const bucket = grouped.get(term.academic_year_id) ?? [];
      bucket.push(term);
      grouped.set(term.academic_year_id, bucket);
    });
    return Array.from(grouped.entries()).map(([yearId, groupTerms]) => ({
      yearId,
      year: yearById.get(yearId) ?? null,
      terms: groupTerms,
    }));
  }, [termsPagination.pageItems, yearById]);

  const termsPerYear = useMemo(() => {
    const counts = new Map<string, number>();
    terms.forEach((term) => counts.set(term.academic_year_id, (counts.get(term.academic_year_id) ?? 0) + 1));
    return counts;
  }, [terms]);

  const enrollmentsPerYear = useMemo(() => {
    const counts = new Map<string, number>();
    enrollments.forEach((enrollment) => {
      counts.set(enrollment.academic_year_id, (counts.get(enrollment.academic_year_id) ?? 0) + 1);
    });
    return counts;
  }, [enrollments]);

  /* ----------------------------- academic years ---------------------------- */

  const openCreateYear = () => {
    setEditingYear(null);
    setYearForm(EMPTY_YEAR_FORM);
    setYearDialogOpen(true);
  };

  const openEditYear = (year: AcademicYear) => {
    setEditingYear(year);
    setYearForm({ name: year.name, start_date: year.start_date, end_date: year.end_date });
    setYearDialogOpen(true);
  };

  const submitYear = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = yearForm.name.trim();
    if (!name) {
      toast.error('Enter a name for the academic year, for example 2026/2027.');
      return;
    }
    if (!yearForm.start_date || !yearForm.end_date) {
      toast.error('Both the start and end dates are required.');
      return;
    }
    if (yearForm.end_date < yearForm.start_date) {
      toast.error('The end date must fall on or after the start date.');
      return;
    }
    if (!tenant?.id) {
      toast.error('No tenant is available for this session.');
      return;
    }

    setYearSaving(true);
    try {
      if (editingYear) {
        await updateAcademicYear(editingYear.id, {
          name,
          start_date: yearForm.start_date,
          end_date: yearForm.end_date,
        });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'AcademicYear',
          entity_id: editingYear.id,
          old_values: {
            name: editingYear.name,
            start_date: editingYear.start_date,
            end_date: editingYear.end_date,
          },
          new_values: { name, start_date: yearForm.start_date, end_date: yearForm.end_date },
        });
        toast.success('Academic year updated.');
      } else {
        await createAcademicYear({
          tenant_id: tenant.id,
          name,
          start_date: yearForm.start_date,
          end_date: yearForm.end_date,
          is_current: false,
        });
        const refreshed = await fetchAcademicYears();
        const created = refreshed.find(
          (year) => year.name === name && year.start_date === yearForm.start_date
        );
        await logAudit({
          action: 'CREATE',
          entity_type: 'AcademicYear',
          entity_id: created?.id ?? name,
          new_values: { name, start_date: yearForm.start_date, end_date: yearForm.end_date },
        });
        toast.success('Academic year created.');
      }
      setYearDialogOpen(false);
      setEditingYear(null);
      setYearForm(EMPTY_YEAR_FORM);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, 'Unable to save the academic year.'));
    } finally {
      setYearSaving(false);
    }
  };

  const makeCurrentYear = async (year: AcademicYear) => {
    setBusyId(year.id);
    try {
      await setCurrentAcademicYear(year.id);
      await logAudit({
        action: 'SET_CURRENT',
        entity_type: 'AcademicYear',
        entity_id: year.id,
        old_values: { is_current: year.is_current },
        new_values: { is_current: true },
      });
      await load();
      toast.success(`"${year.name}" is now the current academic year.`);
    } catch (error) {
      toast.error(errorMessage(error, 'Unable to set the current academic year.'));
    } finally {
      setBusyId(null);
    }
  };

  /* -------------------------------- terms --------------------------------- */

  const openCreateTerm = (presetYearId?: string) => {
    const targetYearId = presetYearId ?? currentYear?.id ?? years[0]?.id ?? '';
    setEditingTerm(null);
    setTermForm({
      ...EMPTY_TERM_FORM,
      academic_year_id: targetYearId,
    });
    setTermDialogOpen(true);
  };

  const openEditTerm = (term: AcademicTerm) => {
    setEditingTerm(term);
    setTermForm({
      academic_year_id: term.academic_year_id,
      name: term.name,
      start_date: term.start_date,
      end_date: term.end_date,
    });
    setTermDialogOpen(true);
  };

  const submitTerm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = termForm.name.trim();
    if (!termForm.academic_year_id) {
      toast.error('Select the academic year this term belongs to.');
      return;
    }
    if (!name) {
      toast.error('Enter a name for the term, for example Term 1.');
      return;
    }
    if (!termForm.start_date || !termForm.end_date) {
      toast.error('Both the start and end dates are required.');
      return;
    }
    if (termForm.end_date < termForm.start_date) {
      toast.error('The end date must fall on or after the start date.');
      return;
    }
    if (!tenant?.id) {
      toast.error('No tenant is available for this session.');
      return;
    }

    setTermSaving(true);
    try {
      if (editingTerm) {
        await updateAcademicTerm(editingTerm.id, {
          academic_year_id: termForm.academic_year_id,
          name,
          start_date: termForm.start_date,
          end_date: termForm.end_date,
        });
        await logAudit({
          action: 'UPDATE',
          entity_type: 'AcademicTerm',
          entity_id: editingTerm.id,
          old_values: {
            academic_year_id: editingTerm.academic_year_id,
            name: editingTerm.name,
            start_date: editingTerm.start_date,
            end_date: editingTerm.end_date,
          },
          new_values: {
            academic_year_id: termForm.academic_year_id,
            name,
            start_date: termForm.start_date,
            end_date: termForm.end_date,
          },
        });
        toast.success('Term updated.');
      } else {
        await createAcademicTerm({
          tenant_id: tenant.id,
          academic_year_id: termForm.academic_year_id,
          name,
          start_date: termForm.start_date,
          end_date: termForm.end_date,
          is_current: false,
        });
        const refreshed = await fetchAcademicTerms();
        const created = refreshed.find(
          (term) =>
            term.academic_year_id === termForm.academic_year_id &&
            term.name === name &&
            term.start_date === termForm.start_date
        );
        await logAudit({
          action: 'CREATE',
          entity_type: 'AcademicTerm',
          entity_id: created?.id ?? name,
          new_values: {
            academic_year_id: termForm.academic_year_id,
            name,
            start_date: termForm.start_date,
            end_date: termForm.end_date,
          },
        });
        toast.success('Term created.');
      }
      setTermDialogOpen(false);
      setEditingTerm(null);
      setTermForm(EMPTY_TERM_FORM);
      await load();
    } catch (error) {
      toast.error(errorMessage(error, 'Unable to save the term.'));
    } finally {
      setTermSaving(false);
    }
  };

  const makeCurrentTerm = async (term: AcademicTerm) => {
    setBusyId(term.id);
    try {
      await setCurrentTerm(term.id);
      await logAudit({
        action: 'SET_CURRENT',
        entity_type: 'AcademicTerm',
        entity_id: term.id,
        old_values: { is_current: term.is_current },
        new_values: { is_current: true },
      });
      await load();
      toast.success(`"${term.name}" is now the current term.`);
    } catch (error) {
      toast.error(errorMessage(error, 'Unable to set the current term.'));
    } finally {
      setBusyId(null);
    }
  };

  /* -------------------------------- delete -------------------------------- */

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === 'year') {
        const termCount = termsPerYear.get(deleteTarget.id) ?? 0;
        if (termCount > 0) {
          const msg = `"${deleteTarget.name}" still holds ${termCount} term${
            termCount === 1 ? '' : 's'
          }. Delete those terms before removing the academic year.`;
          setDeleteError(msg);
          toast.error(msg);
          return;
        }
        const enrollmentCount = enrollmentsPerYear.get(deleteTarget.id) ?? 0;
        if (enrollmentCount > 0) {
          const msg = `"${deleteTarget.name}" is referenced by ${enrollmentCount} enrollment${
            enrollmentCount === 1 ? '' : 's'
          } and cannot be deleted.`;
          setDeleteError(msg);
          toast.error(msg);
          return;
        }
        const year = yearById.get(deleteTarget.id) ?? null;
        await deleteAcademicYear(deleteTarget.id);
        await logAudit({
          action: 'DELETE',
          entity_type: 'AcademicYear',
          entity_id: deleteTarget.id,
          old_values: year
            ? { name: year.name, start_date: year.start_date, end_date: year.end_date }
            : { name: deleteTarget.name },
        });
        toast.success('Academic year deleted.');
      } else {
        const term = terms.find((item) => item.id === deleteTarget.id) ?? null;
        await deleteAcademicTerm(deleteTarget.id);
        await logAudit({
          action: 'DELETE',
          entity_type: 'AcademicTerm',
          entity_id: deleteTarget.id,
          old_values: term
            ? {
                academic_year_id: term.academic_year_id,
                name: term.name,
                start_date: term.start_date,
                end_date: term.end_date,
              }
            : { name: deleteTarget.name },
        });
        toast.success('Term deleted.');
      }
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast.error(
        errorMessage(
          error,
          deleteTarget.kind === 'year'
            ? 'This academic year is still referenced by other records and cannot be deleted.'
            : 'This term is still referenced by other records and cannot be deleted.'
        )
      );
    } finally {
      setDeleting(false);
    }
  };

  /* -------------------------------- render -------------------------------- */

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Academic calendar"
          title="Calendar & terms"
          description="Loading academic years and terms."
        />
        <LoadingBlock label="Loading academic calendar" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Academic calendar"
        title="Calendar & terms"
        description="Define the academic years and teaching terms that anchor enrollment, assessment and reporting across the institution."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => openCreateTerm()} disabled={years.length === 0}>
              <Plus className="h-4 w-4" />
              New term
            </Button>
            <Button size="sm" onClick={openCreateYear}>
              <Plus className="h-4 w-4" />
              New academic year
            </Button>
          </div>
        }
      />

      {loadError ? (
        <div className="flex flex-col gap-3 rounded-sm border border-destructive/30 bg-destructive/10 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Academic years</p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">{years.length}</p>
            <p className="text-xs text-muted-foreground">
              {currentYear ? `Current: ${currentYear.name}` : 'No current year set'}
            </p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Terms</p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">{terms.length}</p>
            <p className="text-xs text-muted-foreground">
              {currentTerm ? `Current: ${currentTerm.name}` : 'No current term set'}
            </p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Calendar events</p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">{calendarEvents.length}</p>
            <p className="text-xs text-muted-foreground">Holidays, breaks, exams & events</p>
          </CardContent>
        </Card>
        <Card className="paper-surface">
          <CardContent className="flex flex-col gap-2 p-5">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Enrollments anchored</p>
            <p className="text-2xl font-semibold leading-none text-foreground tabular-nums">{enrollments.length}</p>
            <p className="text-xs text-muted-foreground">Records tied to an academic year</p>
          </CardContent>
        </Card>
      </div>

      <SchoolCalendarSection
        events={calendarEvents}
        terms={terms}
        years={years}
        canManage={canManageCalendar}
        monthKey={monthKey}
        onMonthChange={setMonthKey}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onCreateEvent={async (payload) => {
          if (typeof api.createSchoolCalendarEvent !== 'function') return;
          const created = await api.createSchoolCalendarEvent({
            ...payload,
            tenant_id: tenant?.id,
            branch_id: currentBranchId || null,
          });
          setCalendarEvents((prev) => [...prev, created]);
        }}
        onUpdateEvent={async (id, patch) => {
          if (typeof api.updateSchoolCalendarEvent !== 'function') return;
          const updated = await api.updateSchoolCalendarEvent(id, patch);
          setCalendarEvents((prev) => prev.map((item) => (item.id === id ? updated : item)));
        }}
        onDeleteEvent={async (id) => {
          if (typeof api.deleteSchoolCalendarEvent !== 'function') return;
          await api.deleteSchoolCalendarEvent(id);
          setCalendarEvents((prev) => prev.filter((item) => item.id !== id));
        }}
      />

      {/* ------------------------------ academic years ------------------------------ */}
      <Card>
        <CardHeader className="pb-3">
          <SectionHeading
            title="Academic years"
            description="Only one year may be current at a time; setting a new one clears the previous selection."
            actions={
              <Button variant="outline" size="sm" onClick={openCreateYear}>
                <Plus className="h-4 w-4" />
                New academic year
              </Button>
            }
          />
        </CardHeader>
        <CardContent className="p-0">
          {years.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No academic years yet"
                description="Create the first academic year to start scheduling terms and enrollments."
                action={
                  <Button size="sm" onClick={openCreateYear}>
                    <Plus className="h-4 w-4" />
                    New academic year
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Academic year</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Start date</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">End date</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Terms</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {yearsPagination.pageItems.map((year) => (
                    <tr key={year.id} className="border-b border-border/60 last:border-0">
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                        <span className="inline-flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-primary" strokeWidth={1.6} />
                          {year.name}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                        {formatDate(year.start_date)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                        {formatDate(year.end_date)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                        {termsPerYear.get(year.id) ?? 0}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        {year.is_current ? (
                          <StatusBadge label="Current" tone="positive" />
                        ) : (
                          <span className="text-xs text-muted-foreground">Not current</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openCreateTerm(year.id)}
                          >
                            <Plus className="h-4 w-4" />
                            Add term
                          </Button>
                          {!year.is_current ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyId === year.id}
                              onClick={() => void makeCurrentYear(year)}
                            >
                              <Check className="h-4 w-4" />
                              Set current
                            </Button>
                          ) : null}
                          <Button variant="ghost" size="sm" onClick={() => openEditYear(year)}>
                            <Pencil className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete ${year.name}`}
                            className="text-destructive hover:text-destructive"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({ kind: 'year', id: year.id, name: year.name });
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={yearsPagination.page}
              pageSize={yearsPagination.pageSize}
              totalItems={yearsPagination.totalItems}
              onPageChange={yearsPagination.setPage}
              onPageSizeChange={yearsPagination.setPageSize}
              itemLabel="years"
            />
            </>
          )}
        </CardContent>
      </Card>

      {/* ---------------------------------- terms ---------------------------------- */}
      <Card>
        <CardHeader className="pb-3">
          <SectionHeading
            title="Terms"
            description="Terms are grouped by academic year. The current term drives the active teaching period."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search terms"
                    value={termSearch}
                    onChange={(event) => {
                      setTermSearch(event.target.value);
                      termsPagination.setPage(1);
                    }}
                    placeholder="Search terms..."
                    className="h-8 w-[180px] pl-8 text-xs"
                  />
                </div>
                <Select
                  value={termYearFilter}
                  onValueChange={(value) => {
                    setTermYearFilter(value);
                    termsPagination.setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-[170px] px-3 text-xs">
                    <SelectValue placeholder="All academic years" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All academic years</SelectItem>
                    {years.map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                  {sortedFilteredTerms.length} of {terms.length} term{terms.length === 1 ? '' : 's'}
                </span>
                <Button variant="outline" size="sm" onClick={() => openCreateTerm()} disabled={years.length === 0}>
                  <Plus className="h-4 w-4" />
                  New term
                </Button>
              </div>
            }
          />
        </CardHeader>
        <CardContent className="p-0">
          {terms.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No terms defined"
                description={
                  years.length === 0
                    ? 'Create an academic year first, then add the terms that belong to it.'
                    : 'Add the teaching terms for each academic year to complete the calendar.'
                }
                action={
                  <Button size="sm" onClick={() => openCreateTerm()} disabled={years.length === 0}>
                    <Plus className="h-4 w-4" />
                    New term
                  </Button>
                }
              />
            </div>
          ) : termGroups.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={termSearch.trim() ? 'No matching terms' : 'No terms for this year'}
                description="Try clearing your search or choosing another academic year."
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    {(termSearch.trim() || termYearFilter !== 'all') ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setTermSearch('');
                          setTermYearFilter('all');
                          termsPagination.setPage(1);
                        }}
                      >
                        Reset filters
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={() => openCreateTerm()}>
                      <Plus className="h-4 w-4" />
                      New term
                    </Button>
                  </div>
                }
              />
            </div>
          ) : (
            <>
              <div className="w-full max-w-full overflow-x-auto bg-card">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Term</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Academic year</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Start date</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">End date</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Duration</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {termGroups.map((group) => (
                    <Fragment key={group.yearId}>
                      <tr className="border-b border-border bg-muted/60">
                        <td className="whitespace-nowrap px-5 py-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                          {group.year?.name ?? 'Unassigned year'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2 text-xs text-muted-foreground">
                          {group.year
                            ? `${formatDate(group.year.start_date)} — ${formatDate(group.year.end_date)}`
                            : '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2 text-xs text-muted-foreground">
                          {group.terms.length} term{group.terms.length === 1 ? '' : 's'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2" />
                        <td className="whitespace-nowrap px-5 py-2" />
                        <td className="whitespace-nowrap px-5 py-2">
                          {group.year?.is_current ? <StatusBadge label="Current year" tone="ink" /> : null}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2" />
                      </tr>
                      {group.terms.map((term) => (
                        <tr key={term.id} className="border-b border-border/60 last:border-0">
                          <td className="whitespace-nowrap px-5 py-3 font-medium text-foreground">
                            {term.name}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                            {yearById.get(term.academic_year_id)?.name ?? '—'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground tabular-nums">
                            {formatDate(term.start_date)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground tabular-nums">
                            {formatDate(term.end_date)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-muted-foreground tabular-nums">
                            {formatTermWeeks(term.start_date, term.end_date)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3">
                            {term.is_current ? (
                              <StatusBadge label="Current" tone="positive" />
                            ) : (
                              <span className="text-xs text-muted-foreground">Not current</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {!term.is_current ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={busyId === term.id}
                                  onClick={() => void makeCurrentTerm(term)}
                                >
                                  <Check className="h-4 w-4" />
                                  Set current
                                </Button>
                              ) : null}
                              <Button variant="ghost" size="sm" onClick={() => openEditTerm(term)}>
                                <Pencil className="h-4 w-4" />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${term.name}`}
                                className="text-destructive hover:text-destructive"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget({ kind: 'term', id: term.id, name: term.name });
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={termsPagination.page}
              pageSize={termsPagination.pageSize}
              totalItems={termsPagination.totalItems}
              onPageChange={termsPagination.setPage}
              onPageSizeChange={termsPagination.setPageSize}
              itemLabel="terms"
            />
            </>
          )}
        </CardContent>
      </Card>

      {/* ------------------------------ year dialog ------------------------------ */}
      <Dialog
        open={yearDialogOpen}
        onOpenChange={(open) => {
          setYearDialogOpen(open);
          if (!open) setEditingYear(null);
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingYear ? 'Edit academic year' : 'New academic year'}</DialogTitle>
            <DialogDescription>
              Academic years frame the terms, enrollments and reporting periods for the institution.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitYear} className="space-y-4">
            <FloatingInput
              id="year-name"
              label="Name"
              value={yearForm.name}
              onChange={(event) => setYearForm((prev) => ({ ...prev, name: event.target.value }))}
            />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <DatePicker
                label="Start date"
                value={yearForm.start_date}
                onChange={(value) => setYearForm((prev) => ({ ...prev, start_date: value }))}
                maxDate={yearForm.end_date || undefined}
                compact
                floatingLabel
              />
              <DatePicker
                label="End date"
                value={yearForm.end_date}
                onChange={(value) => setYearForm((prev) => ({ ...prev, end_date: value }))}
                minDate={yearForm.start_date || undefined}
                compact
                floatingLabel
                calendarAlignment="right"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setYearDialogOpen(false)}
                disabled={yearSaving}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={yearSaving}>
                {yearSaving ? 'Saving…' : editingYear ? 'Save changes' : 'Create year'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------ term dialog ------------------------------ */}
      <Dialog
        open={termDialogOpen}
        onOpenChange={(open) => {
          setTermDialogOpen(open);
          if (!open) setEditingTerm(null);
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingTerm ? 'Edit term' : 'New term'}</DialogTitle>
            <DialogDescription>
              Terms sit inside an academic year and define the active teaching period.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitTerm} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="term-year">Academic year</Label>
              <Select
                value={termForm.academic_year_id}
                onValueChange={(value) => setTermForm((prev) => ({ ...prev, academic_year_id: value }))}
              >
                <SelectTrigger id="term-year" className="px-3">
                  <SelectValue placeholder="Select an academic year" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((year) => (
                    <SelectItem key={year.id} value={year.id}>
                      {year.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {termForm.academic_year_id && yearById.get(termForm.academic_year_id) ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Year window: {formatDate(yearById.get(termForm.academic_year_id)!.start_date)} —{' '}
                  {formatDate(yearById.get(termForm.academic_year_id)!.end_date)}
                </p>
              ) : null}
            </div>
            <FloatingInput
              id="term-name"
              label="Name"
              value={termForm.name}
              onChange={(event) => setTermForm((prev) => ({ ...prev, name: event.target.value }))}
            />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <DatePicker
                label="Start date"
                value={termForm.start_date}
                onChange={(value) => setTermForm((prev) => ({ ...prev, start_date: value }))}
                maxDate={termForm.end_date || undefined}
                compact
                floatingLabel
              />
              <DatePicker
                label="End date"
                value={termForm.end_date}
                onChange={(value) => setTermForm((prev) => ({ ...prev, end_date: value }))}
                minDate={termForm.start_date || undefined}
                compact
                floatingLabel
                calendarAlignment="right"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTermDialogOpen(false)}
                disabled={termSaving}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={termSaving}>
                {termSaving ? 'Saving…' : editingTerm ? 'Save changes' : 'Create term'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ----------------------------- delete confirm ----------------------------- */}
      {deleteTarget !== null ? (
        <ConfirmationDialog
          title={deleteTarget.kind === 'year' ? 'Delete academic year?' : 'Delete term?'}
          description={
            deleteTarget.kind === 'year'
              ? `"${deleteTarget.name}" will be removed permanently. Years that still hold terms or enrollments cannot be deleted.`
              : `"${deleteTarget.name}" will be removed permanently. This action cannot be undone.`
          }
          confirmLabel={deleting ? 'Deleting…' : 'Delete'}
          isPending={deleting}
          isDestructive
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
        >
          {deleteError ? (
            <p className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {deleteError}
            </p>
          ) : null}
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}