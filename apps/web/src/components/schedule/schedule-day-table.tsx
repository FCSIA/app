"use client";

import { useState } from "react";
import { CalendarOff, Lock } from "lucide-react";
import { formatClockTime, lunchPeriodNumber } from "~/apps/shared/school-time";
import { CoursePicker } from "@/components/courses/course-picker";
import type { CourseSummary } from "@/components/courses/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  findScheduleEntry,
  getBlocksForDay,
  getPeriodNumbersForDay,
} from "./schedule-utils";
import type {
  ResolvedSchoolDay,
  ScheduleLunchPeriod,
  SchoolDayBlock,
  StudentScheduleDraftEntry,
} from "./types";

const MAX_SCHEDULE_CLASS_NAME_CHARACTERS = 160;
type ScheduleDayTableProps = {
  day: ResolvedSchoolDay;
  legacyBlocks: SchoolDayBlock[];
  entries: StudentScheduleDraftEntry[];
  lunchPeriod: ScheduleLunchPeriod | null;
  currentBlockKey?: string;
  editing: boolean;
  courses: CourseSummary[];
  preferredGradeLevel?: number;
  onChange: (periodNumber: number, course: CourseSummary | { className: string } | null) => void;
};

function getDayRows(day: ResolvedSchoolDay, editing: boolean, legacyBlocks: SchoolDayBlock[]) {
  if (editing && day.weekday && day.calendarSetupRequired) {
    const blocks = getBlocksForDay(legacyBlocks, day.weekday);
    const periods = getPeriodNumbersForDay(legacyBlocks, day.weekday);
    return [
      ...blocks.filter((block) => block.periodNumber === null).map((block) => ({
        key: block.id,
        periodNumber: null,
        label: block.label,
        timing: block,
      })),
      ...periods.map((periodNumber) => {
        const block = blocks.find((block) => block.periodNumber === periodNumber);
        return {
          key: `period-${periodNumber}`,
          periodNumber,
          label: `Period ${periodNumber}`,
          timing: block ?? null,
        };
      }),
    ];
  }

  return day.blocks.map((block) => ({
    key: block.key,
    periodNumber: block.periodNumber,
    label: block.label,
    timing: block,
  }));
}

export function ScheduleDayTable({
  day,
  legacyBlocks,
  entries,
  lunchPeriod,
  currentBlockKey,
  editing,
  courses,
  preferredGradeLevel,
  onChange,
}: ScheduleDayTableProps) {
  const [manualPeriod, setManualPeriod] = useState<number | null>(null);
  const [manualClassName, setManualClassName] = useState("");
  const lunchNumber = lunchPeriod === null ? null : lunchPeriodNumber(lunchPeriod);
  const rows = getDayRows(day, editing, legacyBlocks);

  if (rows.length === 0) {
    return (
      <Empty size="inline">
        <EmptyHeader>
          <EmptyMedia variant="icon"><CalendarOff /></EmptyMedia>
          <EmptyTitle>No classes</EmptyTitle>
          {day.isSpecial && day.name ? <EmptyDescription>{day.name}</EmptyDescription> : null}
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <Table aria-label="School day schedule" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-15 sm:w-20">Period</TableHead>
            <TableHead scope="col">Class</TableHead>
            <TableHead scope="col" className="w-28 text-right sm:w-44">Time</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ key, periodNumber, label, timing }, index) => {
            const isLunch = periodNumber !== null && periodNumber === lunchNumber;
            const isCurrent = key === currentBlockKey;
            const entry = day.weekday && periodNumber !== null && !isLunch
              ? findScheduleEntry({ entries }, day.weekday, periodNumber)
              : undefined;
            const className = entry?.course?.title || entry?.className;
            const canEditClass = editing && day.weekday && periodNumber !== null && !isLunch;

            return (
              <TableRow key={key} index={index}>
                <TableCell className="tabular-nums text-muted-foreground">{periodNumber ?? "—"}</TableCell>
                <TableCell>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    {canEditClass ? (
                      <CoursePicker
                        courses={courses}
                        selectedCourseId={entry?.courseId ?? null}
                        displayValue={entry?.courseId ? undefined : entry?.className}
                        preferredGradeLevel={preferredGradeLevel}
                        onChange={(course) => onChange(periodNumber, course)}
                        onManualEntry={() => {
                          setManualClassName(entry?.courseId ? "" : (entry?.className ?? ""));
                          setManualPeriod(periodNumber);
                        }}
                        placeholder={className || `Select class for period ${periodNumber}`}
                        className="max-w-full font-normal sm:w-auto"
                      />
                    ) : (
                      <span className={cn("flex min-w-0 items-center gap-2 wrap-anywhere", isLunch && "font-medium")}>
                        {editing && isLunch ? <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /> : null}
                        {isLunch ? "Lunch" : className || label}
                      </span>
                    )}
                    {isCurrent ? <Badge color="orange" size="sm">Now</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                  {timing ? (
                    <div className="flex flex-wrap justify-end gap-x-1">
                      <span className="whitespace-nowrap">{formatClockTime(timing.startTime)}</span>
                      <span className="whitespace-nowrap">– {formatClockTime(timing.endTime)}</span>
                    </div>
                  ) : "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Dialog
        open={editing && manualPeriod !== null}
        onOpenChange={(open) => !open && setManualPeriod(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a class not in the catalog</DialogTitle>
            <DialogDescription>
              Enter the class name shown on your schedule. You can change it
              later.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const className = manualClassName.trim();
              if (manualPeriod == null || !className) return;
              onChange(manualPeriod, { className });
              setManualPeriod(null);
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="manual-class-name">Class name</FieldLabel>
                <Input
                  id="manual-class-name"
                  autoFocus
                  maxLength={MAX_SCHEDULE_CLASS_NAME_CHARACTERS}
                  value={manualClassName}
                  onChange={(event) => setManualClassName(event.target.value)}
                  placeholder="e.g. Work-based learning"
                  required
                />
                <FieldDescription>
                  This will not create a new catalog course. Up to {MAX_SCHEDULE_CLASS_NAME_CHARACTERS} characters.
                </FieldDescription>
              </Field>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setManualPeriod(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!manualClassName.trim()}>
                  Add class
                </Button>
              </div>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
