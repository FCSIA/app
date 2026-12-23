import { errorMessage } from "@/lib/errors";
import { sentenceCaseEnum } from "~/apps/shared/labels";
import {
  SCHOOL_WEEKDAYS,
  currentSchoolWeekday,
  lunchPeriodNumber,
  weekdayForDateKey,
  type SchoolLunchPeriod,
  type SchoolWeekday,
} from '~/apps/shared/school-time';
import { useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import { MapPinned, Pencil } from "lucide-react-native";
import { Alert, StyleSheet, View } from "react-native";
import { useMutation, useQuery } from "@/lib/convex-react";
import { AppHeader, type HeaderMenu } from "@/components/app-header";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import {
  Button,
  IconButton,
  ListRow,
  PressableScale,
  Switch,
  TextField,
  Txt,
  useToast,
} from "@/components/ui";
import { ClassList, SchoolDayCard } from "@/features/dashboard/school-day-card";
import { useSchoolDays } from "@/features/dashboard/use-school-days";
import { ScheduleTable } from "@/features/schedule/schedule-table";
import { useLiveCurrentUser } from "@/lib/auth";
import { useOfflineValue } from "@/lib/offline-cache";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { calendarQueries } from "@/lib/tab-queries";
import { useMinute } from "@/lib/use-minute";
import { usePullToRefresh } from "@/lib/use-pull-to-refresh";

const lunchPeriodOptions = [
  { value: "PERIOD_4", label: "Period 4" },
  { value: "PERIOD_5", label: "Period 5" },
] as const;

/** What is on now, the student's own week, and the form that fills it in. */
export function MyWeekView({ menu }: { menu: HeaderMenu }) {
  const viewer = useLiveCurrentUser();
  return <ViewerWeek key={viewer?._id ?? "signed-out"} menu={menu} />;
}

function ViewerWeek({ menu }: { menu: HeaderMenu }) {
  const user = useLiveCurrentUser();
  const now = useMinute();
  const days = useSchoolDays(now);
  const refreshControl = usePullToRefresh();
  const scheduleQuery = calendarQueries.mySchedule();
  const liveData = useQuery(scheduleQuery.query, scheduleQuery.args);
  const data = useOfflineValue("schedule", liveData);
  const courseCatalogQuery = calendarQueries.courseCatalog();
  const courses = useQuery(courseCatalogQuery.query, courseCatalogQuery.args) ?? [];
  const saveSchedule = useMutation(api.schedule.dashboard.save);
  const { showToast } = useToast();
  const { color, cardBorder } = useTheme();
  const [editing, setEditing] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [base, setBase] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const [lunchPeriod, setLunchPeriod] = useState<SchoolLunchPeriod | null>(null);
  const [draftEntries, setDraftEntries] = useState<any[]>([]);
  const [pickedDay, setSelectedDay] = useState<SchoolWeekday | null>(null);
  // Opens on the day being lived: today, or the next school day once today is over.
  const liveDay = days.finished ? days.upcoming : days.today;
  const selectedDay = pickedDay ?? (liveDay ? weekdayForDateKey(liveDay.dateKey) : null) ?? currentSchoolWeekday();
  const [selectedPeriod, setSelectedPeriod] = useState(1);
  const [courseSearch, setCourseSearch] = useState("");

  const courseMatches = useMemo(() => {
    const search = courseSearch.trim().toLowerCase();
    if (!search) return [];
    return courses
      .filter((course: any) =>
        [course.title, ...(course.courseNumbers ?? []), course.department]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(search)),
      )
      .slice(0, 10);
  }, [courses, courseSearch]);

  function startEditing(schedule: NonNullable<typeof liveData>) {
    setBase(schedule.mySchedule?.revision ?? null);
    const nextLunchPeriod = schedule.mySchedule?.lunchPeriod ?? null;
    setIsPublic(schedule.mySchedule?.isPublic ?? false);
    setLunchPeriod(nextLunchPeriod);
    setDraftEntries([...(schedule.mySchedule?.entries ?? [])]);
    if (nextLunchPeriod && selectedPeriod === lunchPeriodNumber(nextLunchPeriod)) {
      setSelectedPeriod(nextLunchPeriod === "PERIOD_4" ? 5 : 4);
    }
    setEditing(true);
  }

  function selectLunchPeriod(nextLunchPeriod: SchoolLunchPeriod) {
    const periodNumber = lunchPeriodNumber(nextLunchPeriod);
    const conflict = draftEntries.find(
      (entry) => entry.periodNumber === periodNumber,
    );
    if (conflict) {
      showToast({
        title: `Period ${periodNumber} has a class`,
        body: `Clear or move the ${sentenceCaseEnum(conflict.weekday)} class before making it lunch.`,
      });
      return;
    }

    setLunchPeriod(nextLunchPeriod);
    if (selectedPeriod === periodNumber) {
      setSelectedPeriod(nextLunchPeriod === "PERIOD_4" ? 5 : 4);
      setCourseSearch("");
    }
  }

  function setCourse(course: any) {
    setDraftEntries((current) => {
      const without = current.filter(
        (entry) => !(entry.weekday === selectedDay && entry.periodNumber === selectedPeriod),
      );
      return [
        ...without,
        {
          weekday: selectedDay,
          periodNumber: selectedPeriod,
          courseId: course.id,
          className: course.title,
          course,
        },
      ].sort(
        (left, right) =>
          SCHOOL_WEEKDAYS.indexOf(left.weekday) - SCHOOL_WEEKDAYS.indexOf(right.weekday) ||
          left.periodNumber - right.periodNumber,
      );
    });
    setCourseSearch("");
  }

  function clearCourse() {
    setDraftEntries((current) =>
      current.filter(
        (entry) => !(entry.weekday === selectedDay && entry.periodNumber === selectedPeriod),
      ),
    );
  }

  async function saveDraft() {
    if (submitting.current || data.isOffline || !liveData) return;
    const revision = liveData.mySchedule?.revision ?? null;
    if (revision !== base) {
      Alert.alert("Your saved schedule changed",
        "Use the saved schedule to discard your edits, or keep your edits and review them before saving again.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Use saved schedule", onPress: () => setEditing(false) },
          { text: "Keep my edits", onPress: () => setBase(revision) },
        ]);
      return;
    }
    if (!lunchPeriod) {
      showToast({
        title: "Choose a lunch period",
        body: "Lunch must be either Period 4 or Period 5.",
      });
      return;
    }

    submitting.current = true;
    setSaving(true);
    try {
      await saveSchedule({
        expectedRevision: base,
        isPublic,
        lunchPeriod,
        entries: draftEntries.reduce<any[]>((result, entry) => {
          if (!(entry.className ?? entry.course?.title)?.trim()) return result;
          result.push({
            weekday: entry.weekday,
            periodNumber: entry.periodNumber,
            courseId: entry.courseId ?? null,
            className: entry.className ?? entry.course?.title ?? "Class",
          });
          return result;
        }, []),
      });
      setEditing(false);
      showToast({ title: "Schedule saved", tone: "success" });
    } catch (error) {
      showToast({
        title: "Schedule not saved",
        body: errorMessage(error),
      });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  // That day as it really runs, with its own bell times. Other days show the regular week.
  const dated = !editing && liveDay?.blocks.length && weekdayForDateKey(liveDay.dateKey) === selectedDay ? liveDay : null;

  return (
    <Screen
      header={
        <AppHeader
          menu={menu}
          action={
            editing ? (
              <Button title="Cancel" size="sm" variant="ghost" disabled={saving} onPress={() => setEditing(false)} />
            ) : (
              <>
                <IconButton icon={MapPinned} label="Route Finder" variant="ghost" onPress={() => router.push("/route-finder")} />
                <IconButton icon={Pencil} label="Edit schedule" variant="ghost" disabled={!liveData || data.isOffline} onPress={() => liveData && startEditing(liveData)} />
              </>
            )
          }
        />
      }
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      {user && !editing ? <SchoolDayCard user={user} days={days} /> : null}
      <DataBoundary
        data={data.isOffline && data.value === undefined ? null : data.value}
        emptyTitle={data.isOffline ? "Reconnect to load your schedule" : "Schedule unavailable"}
      >
        {(schedule) => {
          const visibleEntries = editing
            ? draftEntries
            : (schedule.mySchedule?.entries ?? []);
          const selectedEntry = visibleEntries.find(
            (entry: any) =>
              entry.weekday === selectedDay && entry.periodNumber === selectedPeriod,
          );

          const daySwitch = (
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {SCHOOL_WEEKDAYS.map((day) => {
                const selected = day === selectedDay;
                return (
                  <PressableScale
                    key={day}
                    accessibilityLabel={sentenceCaseEnum(day)}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setSelectedDay(day);
                      setCourseSearch("");
                    }}
                    style={{ width: 48, height: 48, borderRadius: radii.pill, borderWidth: cardBorder, borderColor: color("border"), alignItems: "center", justifyContent: "center", backgroundColor: color(selected ? "primary" : "secondary") }}
                  >
                    <Txt variant="label" maxFontSizeMultiplier={1.15} style={{ color: color(selected ? "primaryForeground" : "mutedForeground") }}>
                      {`${day[0]}${day.slice(1, 3).toLowerCase()}`}
                    </Txt>
                  </PressableScale>
                );
              })}
            </View>
          );

          return (
            <View style={{ gap: spacing.lg }}>
              {daySwitch}
              {user && dated ? (
                <ClassList user={user} day={dated} now={now} onAddClasses={() => startEditing(schedule)} />
              ) : (
                <ScheduleTable
                  day={selectedDay}
                  entries={visibleEntries}
                  blocks={schedule.blocks}
                  lunchPeriod={editing ? lunchPeriod : schedule.mySchedule?.lunchPeriod}
                  selectedPeriod={editing ? selectedPeriod : undefined}
                  onSelectPeriod={editing ? setSelectedPeriod : undefined}
                />
              )}

              {editing ? (
                <View
                  pointerEvents={saving ? "none" : "auto"}
                  accessibilityElementsHidden={saving}
                  importantForAccessibility={saving ? "no-hide-descendants" : "auto"}
                  style={{
                    gap: spacing.md,
                    borderRadius: radii.lg,
                    backgroundColor: color("secondary"),
                    padding: spacing.lg,
                  }}
                >
                  <View style={{ gap: spacing.md }}>
                    <View style={{ gap: spacing.xs }}>
                      <Txt variant="label">Lunch period</Txt>
                    </View>
                    <LunchPeriodPicker
                      value={lunchPeriod}
                      onChange={selectLunchPeriod}
                    />
                  </View>

                  <View
                    style={{
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.md,
                    }}
                  >
                    <View style={{ flex: 1, gap: spacing.xs }}>
                      <Txt variant="label">Share with friends</Txt>
                    </View>
                    <Switch label="Share schedule with friends" value={isPublic} onValueChange={setIsPublic} />
                  </View>

                  <View style={{ gap: spacing.md }}>
                    <Txt variant="label">
                      Period {selectedPeriod}
                    </Txt>
                    <TextField
                      value={courseSearch}
                      onChangeText={setCourseSearch}
                      placeholder={selectedEntry?.className ?? "Search courses"}
                    />
                    {courseMatches.map((course: any) => (
                      <ListRow
                        key={course.id}
                        title={course.title}
                        onPress={() => setCourse(course)}
                      />
                    ))}
                    {courseSearch.trim() && courseMatches.length === 0 ? (
                      <Txt>
                        No matching courses.
                      </Txt>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    <Button
                      title="Clear"
                      variant="tertiary"
                      disabled={!selectedEntry}
                      onPress={clearCourse}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title="Save"
                      disabled={data.isOffline || !liveData}
                      loading={saving}
                      onPress={saveDraft}
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          );
        }}
      </DataBoundary>
    </Screen>
  );
}

function LunchPeriodPicker({
  value,
  onChange,
}: {
  value: SchoolLunchPeriod | null;
  onChange: (value: SchoolLunchPeriod) => void;
}) {
  const { color } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Lunch period"
      style={{ flexDirection: "row", gap: spacing.sm }}
    >
      {lunchPeriodOptions.map((option) => {
        const selected = value === option.value;
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={`${option.label} lunch`}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radii.pill,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: selected ? color("primary") : color("border"),
              backgroundColor: selected ? color("accent") : color("card"),
              paddingHorizontal: spacing.md,
            }}
          >
            <Txt
              variant="label"
              style={{ color: selected ? color("primary") : color("foreground") }}
            >
              {option.label}
            </Txt>
          </PressableScale>
        );
      })}
    </View>
  );
}
