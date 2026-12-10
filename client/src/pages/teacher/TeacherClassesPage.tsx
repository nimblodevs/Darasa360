import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, LayoutGrid, List, Search, ShieldAlert, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { fetchTeacherClassRosters } from '@/lib/portalsApi';
import { getClassConsolidatedResults } from '@/lib/teacherPortalApi';
import type { TeacherClassRoster } from '@/types/types';
import { TeacherWorkspaceShell } from './TeacherWorkspaceShell';

type ConsolidatedData = Awaited<ReturnType<typeof getClassConsolidatedResults>>;

export default function TeacherClassesPage() {
  const { tenant, activeTeacherId, isAdmin, isPlatformAdmin } = useWorkspace();
  const { profile } = useAuth();
  const [rosters, setRosters] = useState<TeacherClassRoster[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'cards'>('list');
  const [rosterTab, setRosterTab] = useState<'roster' | 'consolidated'>('roster');
  const [consolidated, setConsolidated] = useState<ConsolidatedData | null>(null);
  const [loading, setLoading] = useState(true);

  const schoolId = tenant?.id ?? '';
  const teacherId = activeTeacherId ?? profile?.id ?? '';

  useEffect(() => {
    if (!schoolId || !teacherId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchTeacherClassRosters({
      schoolId,
      teacherId,
      includeAllForAdmin: (isAdmin || isPlatformAdmin) && teacherId === profile?.id,
    })
      .then((data) => {
        if (cancelled) return;
        setRosters(data);
        if (data.length > 0) {
          setSelectedClassId((prev) =>
            prev && data.some((c) => c.classroom_id === prev) ? prev : data[0].classroom_id
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, teacherId, isAdmin, isPlatformAdmin, profile?.id]);

  const activeRoster = useMemo(
    () => rosters.find((c) => c.classroom_id === selectedClassId) ?? rosters[0] ?? null,
    [rosters, selectedClassId]
  );

  useEffect(() => {
    if (!schoolId || !activeRoster || !activeRoster.is_class_teacher) {
      setConsolidated(null);
      if (rosterTab === 'consolidated') setRosterTab('roster');
      return;
    }
    let cancelled = false;
    getClassConsolidatedResults({
      schoolId,
      classroomId: activeRoster.classroom_id,
      students: activeRoster.students,
    }).then((res) => {
      if (!cancelled) setConsolidated(res);
    });
    return () => {
      cancelled = true;
    };
  }, [schoolId, activeRoster, rosterTab]);

  const filteredStudents = useMemo(() => {
    if (!activeRoster) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeRoster.students;
    return activeRoster.students.filter((s) =>
      `${s.first_name} ${s.last_name} ${s.admission_number} ${s.primary_guardian_name ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeRoster, searchQuery]);

  return (
    <TeacherWorkspaceShell
      title="My Classes & Learners"
      description="View your assigned class streams, weekly subject allocations, safe learner flags, and masked guardian contacts."
      actions={
        <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
          <Button
            type="button"
            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('list')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <List className="mr-1 h-3.5 w-3.5" />
            List
          </Button>
          <Button
            type="button"
            variant={viewMode === 'cards' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setViewMode('cards')}
            className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <LayoutGrid className="mr-1 h-3.5 w-3.5" />
            Cards
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading assigned classes…
        </div>
      ) : rosters.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <Users className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="mt-3 text-base font-semibold text-foreground">No classes allocated yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Subject allocations or timetable sessions assigned to you will appear here automatically.
          </p>
        </div>
      ) : (
        <>
          {viewMode === 'list' ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Stream</th>
                    <th className="px-4 py-2.5">Campus · Grade</th>
                    <th className="px-4 py-2.5">Subjects</th>
                    <th className="px-4 py-2.5 text-right">Enrolled</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rosters.map((cls) => {
                    const isSelected = cls.classroom_id === activeRoster?.classroom_id;
                    return (
                      <tr
                        key={cls.classroom_id}
                        className={isSelected ? 'bg-primary/5' : 'hover:bg-muted/20'}
                      >
                        <td className="px-4 py-3 font-medium text-foreground">
                          <button
                            type="button"
                            onClick={() => setSelectedClassId(cls.classroom_id)}
                            className="text-left font-semibold text-primary hover:underline"
                          >
                            {cls.classroom_name}
                          </button>
                          {cls.is_class_teacher ? (
                            <Badge variant="outline" className="ml-2 text-[10px]">
                              Class Teacher
                            </Badge>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {cls.branch_name} · {cls.grade_level_name}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {cls.subjects
                            .map((s) => `${s.subject_name} (${s.lessons_per_week}/wk)`)
                            .join(' · ')}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-foreground">
                          {cls.students.length} / {cls.capacity}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-3">
                            <Link
                              to={`/teacher/attendance?classroom=${cls.classroom_id}`}
                              className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              Roll call
                            </Link>
                            <Link
                              to={`/teacher/gradebook?classroom=${cls.classroom_id}`}
                              className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              Grading
                            </Link>
                            <Link
                              to={`/teacher/assignments?classroom=${cls.classroom_id}`}
                              className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                            >
                              Assignments
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {rosters.map((cls) => {
                const isSelected = cls.classroom_id === activeRoster?.classroom_id;
                return (
                  <div
                    key={cls.classroom_id}
                    className={`rounded-xl border bg-card p-5 transition-colors ${
                      isSelected ? 'border-primary' : 'border-border'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-foreground">
                            {cls.classroom_name}
                          </h3>
                          {cls.is_class_teacher ? (
                            <Badge variant="outline" className="text-[10px]">
                              Class Teacher
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {cls.branch_name} · {cls.grade_level_name}
                        </p>
                      </div>
                      <span className="text-xs font-medium tabular-nums text-foreground">
                        {cls.students.length}/{cls.capacity} learners
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {cls.subjects
                        .map((s) => `${s.subject_name} (${s.lessons_per_week}/wk)`)
                        .join(' · ')}
                    </p>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'secondary' : 'outline'}
                        onClick={() => setSelectedClassId(cls.classroom_id)}
                        className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
                      >
                        View roster
                      </Button>
                      <div className="flex gap-2">
                        <Link
                          to={`/teacher/attendance?classroom=${cls.classroom_id}`}
                          className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                        >
                          Attendance
                        </Link>
                        <Link
                          to={`/teacher/gradebook?classroom=${cls.classroom_id}`}
                          className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                        >
                          Grading
                        </Link>
                        <Link
                          to={`/teacher/assignments?classroom=${cls.classroom_id}`}
                          className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                        >
                          Assignments
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeRoster ? (
            <section className="rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-foreground">
                      {activeRoster.classroom_name} Learner Roster
                    </h2>
                    {activeRoster.is_class_teacher ? (
                      <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
                        <button
                          type="button"
                          onClick={() => setRosterTab('roster')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            rosterTab === 'roster'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Roster
                        </button>
                        <button
                          type="button"
                          onClick={() => setRosterTab('consolidated')}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                            rosterTab === 'consolidated'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <BarChart3 className="h-3 w-3" />
                          Consolidated Results
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {activeRoster.students.length} active learners · Safe care flags &amp; masked guardian contacts
                  </p>
                </div>
                {rosterTab === 'roster' ? (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter learner or guardian…"
                      className="h-8 pl-8 text-sm"
                    />
                  </div>
                ) : null}
              </div>

              {rosterTab === 'consolidated' && consolidated ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Admission #</th>
                        <th className="px-4 py-2.5">Learner</th>
                        {consolidated.subjectColumns.map((col) => (
                          <th key={col.subject_id} className="px-4 py-2.5 text-right">
                            {col.subject_name}
                          </th>
                        ))}
                        <th className="px-4 py-2.5 text-right">Overall Avg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {consolidated.rows.map((row) => (
                        <tr key={row.student_id} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                            {row.admission_number}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-foreground">
                            <Link
                              to={`/teacher/classes/${activeRoster.classroom_id}/students/${row.student_id}`}
                              className="hover:underline"
                            >
                              {row.student_name}
                            </Link>
                          </td>
                          {consolidated.subjectColumns.map((col) => (
                            <td
                              key={col.subject_id}
                              className="px-4 py-2.5 text-right tabular-nums text-foreground"
                            >
                              {row.bySubject[col.subject_id] !== null &&
                              row.bySubject[col.subject_id] !== undefined
                                ? `${row.bySubject[col.subject_id]}%`
                                : '—'}
                            </td>
                          ))}
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-primary">
                            {row.overallPercent !== null ? `${row.overallPercent}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : filteredStudents.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">
                  No learners match your search criteria.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">Admission #</th>
                        <th className="px-4 py-2.5">Learner Name</th>
                        <th className="px-4 py-2.5">Care Flags</th>
                        <th className="px-4 py-2.5">Primary Guardian</th>
                        <th className="px-4 py-2.5 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredStudents.map((st) => {
                        const masked =
                          st.masked_guardian_phone ??
                          (st.primary_guardian_phone
                            ? `${st.primary_guardian_phone.slice(0, 4)}***${st.primary_guardian_phone.slice(-3)}`
                            : null);
                        return (
                          <tr key={st.student_id} className="hover:bg-muted/20">
                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground tabular-nums">
                              {st.admission_number}
                            </td>
                            <td className="px-4 py-3 font-medium text-foreground">
                              {st.first_name} {st.last_name}
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                · {st.gender}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1">
                                {st.has_allergy_alert ? (
                                  <Badge
                                    variant="outline"
                                    className="border-amber-300 bg-amber-50 text-[10px] text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                                  >
                                    <ShieldAlert className="mr-1 h-2.5 w-2.5" />
                                    Allergy Alert
                                  </Badge>
                                ) : null}
                                {st.has_welfare_flag ? (
                                  <Badge variant="outline" className="text-[10px]">
                                    Welfare Watch
                                  </Badge>
                                ) : null}
                                {(st.flags ?? []).map((f) => (
                                  <Badge key={f} variant="secondary" className="text-[10px]">
                                    {f}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-foreground">
                              {st.primary_guardian_name ? (
                                <>
                                  {st.primary_guardian_name}
                                  {masked ? (
                                    <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                                      · {masked}
                                    </span>
                                  ) : null}
                                </>
                              ) : (
                                <span className="text-muted-foreground">No guardian linked</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Link
                                to={`/teacher/classes/${activeRoster.classroom_id}/students/${st.student_id}`}
                                className="text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
                              >
                                Open profile
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </>
      )}
    </TeacherWorkspaceShell>
  );
}
