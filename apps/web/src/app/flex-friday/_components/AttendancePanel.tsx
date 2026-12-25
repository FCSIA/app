import { displayName } from '~/apps/shared/user-name';
import type { FunctionReturnType } from 'convex/server';
import { api } from '~/apps/convex/src/_generated/api';
import type { Id } from '~/apps/convex/src/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, Clock, X, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CARD_SURFACE_FOREGROUND } from '@/lib/surface-classes';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import type { FlexAttendanceStatus } from '~/apps/convex/src/validators';

type AttendanceStatus = FlexAttendanceStatus;

type RosterResponse = NonNullable<FunctionReturnType<typeof api.flexFriday.attendance.getRoster>>;
type RosterStudent = NonNullable<RosterResponse['registrations'][number]['student']>;

const STATUS_BUTTONS = [
  { value: 'PRESENT', label: 'present', Icon: Check, active: 'bg-tone-positive/15 text-tone-positive', idle: 'hover:bg-tone-positive/10 hover:text-tone-positive' },
  { value: 'ABSENT', label: 'absent', Icon: X, active: 'bg-destructive/15 text-destructive', idle: 'hover:bg-destructive/10 hover:text-destructive' },
  { value: 'TARDY', label: 'tardy', Icon: Clock, active: 'bg-tone-social/15 text-tone-social', idle: 'hover:bg-tone-social/10 hover:text-tone-social' },
  { value: 'EXCUSED', label: 'excused', Icon: Minus, active: 'bg-tone-caution/15 text-tone-caution', idle: 'hover:bg-tone-caution/10 hover:text-tone-caution' },
] as const;

interface Props {
  roster: RosterResponse | null | undefined;
  isLoading: boolean;
  onMark: (studentId: Id<'users'>, status: AttendanceStatus) => void;
  onClear: (studentId: Id<'users'>) => void;
  actionPending: string | null;
}

export function AttendancePanel({
  roster,
  isLoading,
  onMark,
  onClear,
  actionPending,
}: Props) {
  if (isLoading) {
    return (
      <div className={`flex flex-col gap-2 rounded-xl border border-border/60 bg-card p-3 ${CARD_SURFACE_FOREGROUND}`}>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (!roster) {
    return (
      <Empty size="inline" frame="panel">
        <EmptyHeader>
          <EmptyTitle>No roster available</EmptyTitle>
          <EmptyDescription>This workshop does not have roster data yet.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const studentMap = new Map<Id<'users'>, RosterStudent>();
  roster.registrations.forEach((r) => {
    if (r.student) studentMap.set(r.student._id, r.student);
  });
  roster.assignments.forEach((a) => {
    if (a.student) studentMap.set(a.student._id, a.student);
  });

  const attendanceMap = new Map<Id<'users'>, AttendanceStatus>();
  roster.attendances.forEach((a) => attendanceMap.set(a.studentId, a.status));

  const students = Array.from(studentMap.values()).sort((a, b) =>
    a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName)
  );

  return (
    <section className={`flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-3 ${CARD_SURFACE_FOREGROUND}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">Attendance roster</h3>
        <Badge variant="solid" color="gray" size="sm">
          {students.length} {students.length === 1 ? 'student' : 'students'}
        </Badge>
      </div>

      <div className="grid gap-2">
        {students.map((student) => {
          const status = attendanceMap.get(student._id);
          return (
            <div key={student._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background p-2.5 transition-colors hover:bg-hover">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {displayName(student)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Grade {student.gradeLevel || '—'}
                </p>
              </div>

              <div className="flex items-center gap-1">
                {STATUS_BUTTONS.map(({ value, label, Icon, active, idle }) => {
                  const selected = status === value;
                  return (
                    <Button
                      key={value}
                      size="icon-sm"
                      variant="ghost"
                      className={selected ? active : cn('text-muted-foreground', idle)}
                      aria-label={`${selected ? `Clear ${label} status for` : `Mark ${label}:`} ${displayName(student)}`}
                      aria-pressed={selected}
                      loading={actionPending === `attendance:${student._id}:${value}` || (selected && actionPending === `attendance-clear:${student._id}`)}
                      onClick={() => selected ? onClear(student._id) : onMark(student._id, value)}
                      disabled={actionPending !== null}
                    >
                      <Icon />
                    </Button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
