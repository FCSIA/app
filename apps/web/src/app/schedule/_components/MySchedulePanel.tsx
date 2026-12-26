"use client";

import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, Ellipsis, Pencil, Save, TriangleAlert, Utensils } from "lucide-react";
import { useState } from "react";
import { calendarDate } from "@/components/calendar/calendar-date";
import { ScheduleDatePicker } from "@/components/schedule/schedule-date-picker";
import { ScheduleDayTable } from "@/components/schedule/schedule-day-table";
import { ScheduleImportDialog } from "@/components/schedule/schedule-import-dialog";
import { findCurrentAndNext } from "@/components/schedule/schedule-utils";
import type { ScheduleLunchPeriod } from "@/components/schedule/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { schoolDateKey } from "~/apps/shared/school-time";
import { useQuery } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useScheduleWorkspace } from "./ScheduleWorkspaceProvider";

function shiftDateKey(dateKey: string, amount: number) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function MySchedulePanel() {
  const {
    applyImportedSchedule,
    blocks,
    courses,
    data,
    handleSaveSchedule,
    hasScheduleConflict,
    resolveScheduleConflict,
    isPublic,
    isScheduleDirty,
    lunchPeriod,
    pendingActions,
    scheduleEntries,
    selectedDateKey,
    setIsPublic,
    setLunchPeriod,
    setSelectedDateKey,
    updateScheduleEntry,
    user,
  } = useScheduleWorkspace();
  const [editing, setEditing] = useState(false);
  const nextSchoolDay = useQuery(api.schedule.dashboard.nearestSchoolDay, { dateKey: selectedDateKey, direction: 1 });
  const day = data?.resolvedDay.dateKey === selectedDateKey ? data.resolvedDay : undefined;
  const now = calendarDate();
  const currentBlockKey = day?.dateKey === schoolDateKey(now)
    ? findCurrentAndNext(day.blocks, now.getHours() * 60 + now.getMinutes()).current?.key
    : undefined;

  return (
    <section aria-label="My schedule" className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <Tooltip content="Previous day">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous day"
              onClick={() => setSelectedDateKey(shiftDateKey(selectedDateKey, -1))}
            >
              <ChevronLeft />
            </Button>
          </Tooltip>
          <ScheduleDatePicker dateKey={selectedDateKey} onDateChange={setSelectedDateKey} />
          <Tooltip content="Next day">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next day"
              onClick={() => setSelectedDateKey(shiftDateKey(selectedDateKey, 1))}
            >
              <ChevronRight />
            </Button>
          </Tooltip>
        </div>
        <div className="hidden items-center gap-x-4 sm:flex">
          <Switch
            label="Visible to friends"
            size="compact"
            checked={isPublic}
            onToggle={() => setIsPublic((visible) => !visible)}
          />
          <Button
            type="button"
            variant={editing ? "ghost" : "tertiary"}
            leadingIcon={editing ? undefined : Pencil}
            onClick={() => setEditing((value) => !value)}
          >
            {editing ? "View schedule" : "Edit schedule"}
          </Button>
          {isScheduleDirty || pendingActions.has("save-schedule") ? (
            <Button
              type="button"
              leadingIcon={Save}
              loading={pendingActions.has("save-schedule")}
              disabled={hasScheduleConflict}
              onClick={handleSaveSchedule}
            >
              Save schedule
            </Button>
          ) : null}
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Schedule options" className="sm:hidden">
              <Ellipsis />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-56 flex-col gap-2 p-3 sm:hidden">
            <Switch label="Visible to friends" size="compact" checked={isPublic} onToggle={() => setIsPublic((visible) => !visible)} />
            <Button type="button" variant="ghost" onClick={() => setEditing((value) => !value)}>
              {editing ? "View schedule" : "Edit schedule"}
            </Button>
            {isScheduleDirty || pendingActions.has("save-schedule") ? (
              <Button type="button" leadingIcon={Save} loading={pendingActions.has("save-schedule")} disabled={hasScheduleConflict} onClick={handleSaveSchedule}>Save schedule</Button>
            ) : null}
          </PopoverContent>
        </Popover>
      </header>

      {hasScheduleConflict ? (
        <Alert>
          <TriangleAlert />
          <AlertTitle>Your saved schedule changed</AlertTitle>
          <AlertDescription>
            <p>Use the saved schedule to discard your edits, or keep your edits and review them before replacing the saved schedule.</p>
            <Button variant="tertiary" onClick={() => resolveScheduleConflict("saved")}>Use saved schedule</Button>
            <Button variant="ghost" onClick={() => resolveScheduleConflict("draft")}>Keep my edits</Button>
          </AlertDescription>
        </Alert>
      ) : null}



      {day?.isSpecial && day.blocks.length > 0 ? (
        <div className="flex items-center gap-2">
          <Badge color="orange" size="sm">Special day</Badge>
          <span className="text-sm text-muted-foreground">{day.name}</span>
        </div>
      ) : null}

      {lunchPeriod === null ? (
        <Alert>
          <TriangleAlert />
          <AlertTitle>Choose a lunch period</AlertTitle>
          <AlertDescription>
            Clear the class in Period 4 or 5, then choose that period with Edit lunch.
          </AlertDescription>
        </Alert>
      ) : null}

      {day && !editing && day.blocks.length === 0 ? (
        <Empty size="inline">
          <EmptyHeader>
            <EmptyMedia>
              <svg viewBox="0 0 64 64" className="size-16 text-primary" aria-hidden="true">
                <path fill="currentColor" opacity=".45" d="M32 51 8 39l24-12 24 12z" />
                <path fill="currentColor" d="M32 43c-4-8-5-14-2-20 2 1 4 3 5 6l4-1-3 5c3 2 7 2 12-2-2 7-7 11-16 12ZM28 39C18 38 12 33 9 24c6 5 11 7 17 7-7-5-10-11-9-18 4 7 8 11 14 14-3 4-4 8-3 12Z" />
                <path fill="currentColor" opacity=".7" d="m32 43-7 13 7-4 7 4z" />
              </svg>
            </EmptyMedia>
            <EmptyTitle>No classes</EmptyTitle>
          </EmptyHeader>
          <Button variant="tertiary" disabled={!nextSchoolDay} onClick={() => { if (nextSchoolDay) setSelectedDateKey(nextSchoolDay); }}>Go to next school day</Button>
        </Empty>
      ) : day ? (
        <ScheduleDayTable
          key={day.dateKey}
          day={day}
          legacyBlocks={blocks}
          entries={scheduleEntries}
          lunchPeriod={lunchPeriod}
          currentBlockKey={currentBlockKey}
          editing={editing}
          courses={courses}
          preferredGradeLevel={user?.gradeLevel ?? undefined}
          onChange={(periodNumber, course) => {
            if (day.weekday) updateScheduleEntry(day.weekday, periodNumber, course);
          }}
        />
      ) : (
        <p role="status" className="py-4 text-sm text-muted-foreground">Loading school day…</p>
      )}

      {editing ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <LunchPeriodPicker lunchPeriod={lunchPeriod} onChange={setLunchPeriod} />
          <ScheduleImportDialog courses={courses} onApply={applyImportedSchedule} />
          <Button asChild variant="ghost" size="sm" leadingIcon={BookOpen}>
            <Link href="/courses">Course catalog</Link>
          </Button>
        </div>
      ) : null}

      {day?.isSpecial && day.blocks.length > 0 && day.omittedPeriods.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Not meeting: {day.omittedPeriods.map((period) => `Period ${period}`).join(", ")}
        </p>
      ) : null}
    </section>
  );
}

function LunchPeriodPicker({ lunchPeriod, onChange }: {
  lunchPeriod: ScheduleLunchPeriod | null;
  onChange: (period: ScheduleLunchPeriod) => boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" leadingIcon={Utensils}>
          Edit lunch
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-44 p-1.5">
        <RadioGroup
          value={lunchPeriod ?? ""}
          onValueChange={(value) => {
            if ((value === "PERIOD_4" || value === "PERIOD_5") && onChange(value)) setOpen(false);
          }}
          className="w-full"
          aria-label="Lunch period"
        >
          <RadioItem value="PERIOD_4" label="Period 4" index={0} className="w-full" />
          <RadioItem value="PERIOD_5" label="Period 5" index={1} className="w-full" />
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
}
