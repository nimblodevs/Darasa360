import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, History, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import {
  assignTimetableSubstitution,
  listTimetableChangeLogs,
  listTimetableSubstitutions,
} from '@/lib/timetableApi';
import { formatTimeRange } from './timetableConstants';
import type { SubstitutionStatus } from '@/types/types';

interface SubstitutionsAndLogsTabProps {
  schoolId: string;
  selectedVersionId: string;
}

export function SubstitutionsAndLogsTab({
  schoolId,
  selectedVersionId,
}: SubstitutionsAndLogsTabProps) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedCoverByEntry, setSelectedCoverByEntry] = useState<Record<string, string>>({});
  const [coverReasonByEntry, setCoverReasonByEntry] = useState<Record<string, string>>({});

  const subsQuery = useQuery({
    queryKey: ['timetable', 'substitutions', schoolId, date, selectedVersionId],
    queryFn: () =>
      listTimetableSubstitutions({
        schoolId,
        date,
        versionId: selectedVersionId || undefined,
      }),
    enabled: Boolean(schoolId),
  });

  const logsQuery = useQuery({
    queryKey: ['timetable', 'changes', schoolId, selectedVersionId],
    queryFn: () =>
      listTimetableChangeLogs({
        schoolId,
        versionId: selectedVersionId || undefined,
      }),
    enabled: Boolean(schoolId),
  });

  const assignMutation = useMutation({
    mutationFn: (payload: {
      date: string;
      timetableEntryId: string;
      absentTeacherId: string;
      coverTeacherId: string | null;
      status: SubstitutionStatus;
      reason: string;
    }) => assignTimetableSubstitution(payload, { schoolId }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['timetable'] });
      toast.success(
        variables.status === 'NO_COVER_NEEDED'
          ? 'Lesson marked as no cover needed.'
          : 'Cover teacher assigned and notified.'
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Unable to save cover.'),
  });

  const subsData = subsQuery.data;
  const absentTeachers = subsData?.absentTeachers ?? [];
  const affectedLessons = subsData?.affectedLessons ?? [];
  const changeLogs = logsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Daily Cover &amp; Substitutions
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Teachers marked unavailable or needing cover surface affected lessons for replacement assignment.
            </p>
          </div>
          <div className="w-48">
            <DatePicker
              label="Cover date"
              value={date}
              onChange={(nextDate) => setDate(nextDate)}
              compact
              floatingLabel
              calendarAlignment="right"
            />
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-soft/50 p-3.5 text-xs">
          <span className="font-semibold text-foreground">
            Unavailable teachers ({absentTeachers.length}):{' '}
          </span>
          {absentTeachers.length === 0 ? (
            <span className="text-muted-foreground">
              No teachers marked absent on {date}; showing scheduled lessons for ad-hoc cover assignment.
            </span>
          ) : (
            <span className="text-muted-foreground">
              {absentTeachers.map((t) => `${t.teacherName} (${t.reason})`).join(' · ')}
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {affectedLessons.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No scheduled lessons require cover on {date}.
            </p>
          ) : (
            affectedLessons.map((lesson) => {
              const currentSub = lesson.substitution;
              const selectedTeacherId =
                selectedCoverByEntry[lesson.timetableEntryId] ??
                currentSub?.coverTeacherId ??
                lesson.suggestedCovers?.[0]?.teacherId ??
                '';

              return (
                <div
                  key={lesson.timetableEntryId}
                  className="rounded-xl border border-border bg-soft/25 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {lesson.subjectName} · {lesson.streamLabel}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {lesson.periodName} ({formatTimeRange(lesson.startTime, lesson.endTime)}) ·{' '}
                        {lesson.roomName || 'Room TBD'} · Regular teacher:{' '}
                        <span className="font-medium text-foreground">
                          {lesson.absentTeacherName}
                        </span>
                        {lesson.absenceReason ? ` (${lesson.absenceReason})` : ''}
                      </p>
                    </div>
                    <div className="text-xs font-medium">
                      {currentSub?.status === 'ASSIGNED' ? (
                        <span className="inline-flex items-center gap-1 text-forest">
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Covered by {currentSub.coverTeacherName}
                        </span>
                      ) : currentSub?.status === 'NO_COVER_NEEDED' ? (
                        <span className="text-muted-foreground">No cover needed</span>
                      ) : (
                        <span className="text-warning">Cover pending</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Cover teacher for ${lesson.subjectName}`}
                      value={selectedTeacherId}
                      onChange={(e) =>
                        setSelectedCoverByEntry((prev) => ({
                          ...prev,
                          [lesson.timetableEntryId]: e.target.value,
                        }))
                      }
                      className="h-9 min-w-[230px] rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
                    >
                      <option value="">Select cover teacher…</option>
                      {(lesson.suggestedCovers ?? []).map((cand) => (
                        <option key={cand.teacherId} value={cand.teacherId}>
                          {cand.teacherName} · {cand.qualified ? 'Qualified' : 'Other dept'} ·{' '}
                          {cand.coverCount} covers
                        </option>
                      ))}
                    </select>

                    <Input
                      type="text"
                      placeholder="Cover note (optional)"
                      value={coverReasonByEntry[lesson.timetableEntryId] ?? ''}
                      onChange={(e) =>
                        setCoverReasonByEntry((prev) => ({
                          ...prev,
                          [lesson.timetableEntryId]: e.target.value,
                        }))
                      }
                      className="h-9 min-w-[180px] flex-1 text-xs"
                    />

                    <Button
                      type="button"
                      size="sm"
                      disabled={!selectedTeacherId || assignMutation.isPending}
                      onClick={() =>
                        assignMutation.mutate({
                          date,
                          timetableEntryId: lesson.timetableEntryId,
                          absentTeacherId: lesson.absentTeacherId,
                          coverTeacherId: selectedTeacherId,
                          status: 'ASSIGNED',
                          reason:
                            coverReasonByEntry[lesson.timetableEntryId] ||
                            lesson.absenceReason ||
                            'Staff absence cover',
                        })
                      }
                    >
                      <UserCheck className="size-3.5" aria-hidden="true" />
                      Assign cover
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={assignMutation.isPending}
                      onClick={() =>
                        assignMutation.mutate({
                          date,
                          timetableEntryId: lesson.timetableEntryId,
                          absentTeacherId: lesson.absentTeacherId,
                          coverTeacherId: null,
                          status: 'NO_COVER_NEEDED',
                          reason:
                            coverReasonByEntry[lesson.timetableEntryId] ||
                            'Study period / combined class',
                        })
                      }
                    >
                      No cover needed
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-2">
          <History className="size-4 text-forest" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">
            Timetable Revision &amp; Lock Audit Log
          </h3>
        </div>
        {changeLogs.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">No timetable changes logged yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-border/70">
            {changeLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-foreground">
                    {log.action} · {log.versionName}
                  </p>
                  <p className="text-muted-foreground">
                    {log.reason || 'Routine schedule edit'} · By {log.changedByName || 'Admin'}
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {String(log.changedAt || '').slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
