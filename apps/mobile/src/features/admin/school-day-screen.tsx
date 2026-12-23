import { useState } from "react";
import { Alert } from "react-native";
import type { FunctionReturnType } from "convex/server";
import { addMonths, format } from "date-fns";
import { CalendarOff, Clock3, Plus, X } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { NameSheet } from "@/components/name-sheet";
import { AppDetailHeader } from "@/components/screen";
import { SettingsRow } from "@/components/settings-row";
import { SwipePages } from "@/components/swipe-pages";
import { Button, ChipGroup, DateTimePicker, Empty, IconButton, ListRow, RowGroup, Section, SegmentedControl, Sheet, TextField, Txt } from "@/components/ui";
import { nextSchoolDateKey } from "@/features/dashboard/schedule-day";
import { useClock } from "@/lib/clock";
import { clockToDate, dateToClock } from "@/lib/clock-time";
import { useMutation, useQuery } from "@/lib/convex-react";
import { useTask } from "@/lib/use-task";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { clockMinutes, formatClockTime, SCHOOL_WEEKDAYS, schoolDateKey } from "~/apps/shared/school-time";

const periods = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
const blockKinds = [
  { label: "Period", value: "PERIOD" },
  { label: "Other", value: "CUSTOM" },
] as const;

type Workspace = FunctionReturnType<typeof api.schedule.dayPlans.getAdminWorkspace>;
type Template = Workspace["templates"][number];
type Block = { label: string; periodNumber: number | null; startTime: string; endTime: string };
type BlockForm = { kind: (typeof blockKinds)[number]["value"]; periodNumber: string; label: string; startTime: string; endTime: string };
type TemplateId = Id<"schoolDayTemplates">;

const byStart = (left: Block, right: Block) => clockMinutes(left.startTime) - clockMinutes(right.startTime);
const plain = ({ label, periodNumber, startTime, endTime }: Block): Block => ({ label, periodNumber, startTime, endTime });
const sameBlock = (left: Block, right: Block) =>
  left.periodNumber === null ? right.periodNumber === null && left.label === right.label : left.periodNumber === right.periodNumber;

/** The regular bell schedule, the special ones, and which dates use them. */
export function SchoolDayScreen() {
  const today = schoolDateKey();
  const workspace = useQuery(api.schedule.dayPlans.getAdminWorkspace, { dateKey: today });
  const nextMonth = useQuery(api.schedule.dayPlans.getAdminWorkspace, {
    dateKey: format(addMonths(new Date(`${today.slice(0, 8)}01T12:00:00`), 1), "yyyy-MM-dd"),
  });

  return (
    <DataBoundary data={workspace} missing="page">
      {(data) => (
        <SwipePages
          header={(menu) => <AppDetailHeader title="School day" menu={menu} />}
          pages={[
            { id: "times", title: "Bell times", content: <BellTimes workspace={data} /> },
            {
              id: "dates",
              title: "Special days",
              content: (
                <SpecialDays
                  templates={data.templates.filter((template) => template.id !== data.regularTemplateId)}
                  assignments={[...data.monthAssignments, ...(nextMonth?.monthAssignments ?? [])]
                    .filter((assignment) => assignment.dateKey >= today)
                    .sort((left, right) => left.dateKey.localeCompare(right.dateKey))}
                />
              ),
            },
          ]}
        />
      )}
    </DataBoundary>
  );
}

function BellTimes({ workspace }: { workspace: Workspace }) {
  const { use24HourTime } = useClock();
  const saveTemplate = useMutation(api.schedule.dayPlans.saveTemplate);
  const createBlock = useMutation(api.schedule.blocks.createBlock);
  const updateBlock = useMutation(api.schedule.blocks.updateBlock);
  const deleteBlock = useMutation(api.schedule.blocks.deleteBlock);
  const weekly = useQuery(api.schedule.dashboard.get, {});
  const { busy, run } = useTask();
  const templates = workspace.templates
    .filter((template) => template.kind !== "NO_SCHOOL")
    .sort((left, right) => Number(right.id === workspace.regularTemplateId) - Number(left.id === workspace.regularTemplateId));
  const [selectedId, setSelectedId] = useState<TemplateId | null>(workspace.regularTemplateId);
  const [naming, setNaming] = useState(false);
  const [editing, setEditing] = useState<Block | "new" | null>(null);
  const selected = templates.find((template) => template.id === selectedId) ?? templates[0];
  const blocks = (selected?.blocks ?? []).map(plain);

  /** Class lists read the regular day from the weekly blocks, so both change together. */
  async function mirrorRegularDay(before: Block | null, after: Block | null) {
    if (selected?.id !== workspace.regularTemplateId) return;
    for (const weekday of SCHOOL_WEEKDAYS) {
      const existing = before && weekly?.blocks.find((block) => block.weekday === weekday && sameBlock(before, { ...block, periodNumber: block.periodNumber ?? null }));
      const payload = after && {
        weekday,
        kind: after.periodNumber === null ? ("CUSTOM" as const) : ("PERIOD" as const),
        periodNumber: after.periodNumber ?? undefined,
        label: after.periodNumber === null ? after.label : undefined,
        startTime: after.startTime,
        endTime: after.endTime,
      };
      if (existing && payload) await updateBlock({ blockId: existing.id, ...payload });
      else if (existing) await deleteBlock({ blockId: existing.id });
      else if (payload) await createBlock(payload);
    }
  }

  async function change(before: Block | null, after: Block | null) {
    if (!selected) return false;
    const kept = before ? blocks.filter((block) => !sameBlock(block, before)) : blocks;
    const saved = await run("save", "Bell times not saved", async () => {
      await saveTemplate({
        templateId: selected.id,
        name: selected.name,
        kind: selected.kind,
        blocks: (after ? [...kept, after] : kept).sort(byStart),
      });
      await mirrorRegularDay(before, after);
    }, "Bell times saved");
    if (saved) setEditing(null);
    return saved;
  }

  function confirmRemove(block: Block) {
    Alert.alert(`Remove ${block.label}?`, `It leaves ${selected?.name ?? "this schedule"} for everyone.`, [
      { text: "Keep", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void change(block, null) },
    ]);
  }

  return (
    <>
      <ChipGroup
        values={templates.map((template) => template.id)}
        labels={Object.fromEntries(templates.map((template) => [template.id, template.name])) as Record<TemplateId, string>}
        selected={selected ? [selected.id] : []}
        onToggle={setSelectedId}
      />
      <Section
        title={selected?.name ?? "Bell times"}
        action={selected ? <Button title="Add" icon={Plus} size="sm" variant="ghost" onPress={() => setEditing("new")} /> : undefined}
      >
        {blocks.length ? <RowGroup inset={spacing.lg}>{blocks.map((block) => (
          <ListRow
            key={`${block.periodNumber}-${block.label}`}
            title={block.label}
            value={`${formatClockTime(block.startTime, use24HourTime)} – ${formatClockTime(block.endTime, use24HourTime)}`}
            onPress={() => setEditing(block)}
          />
        ))}</RowGroup> : <Txt>No times yet.</Txt>}
      </Section>
      <Button title="New schedule" icon={Plus} variant="secondary" onPress={() => setNaming(true)} />

      <BlockSheet
        key={editing === null ? "closed" : editing === "new" ? "new" : `${editing.periodNumber}-${editing.label}`}
        block={editing}
        blocks={blocks}
        busy={busy !== null}
        onClose={() => setEditing(null)}
        onSave={(block) => void change(editing === "new" ? null : editing, block)}
        onDelete={editing && editing !== "new" && blocks.length > 1 ? () => confirmRemove(editing) : undefined}
      />
      <NameSheet
        open={naming}
        title="New schedule"
        label="Name"
        placeholder="Early release, pep rally…"
        submitLabel="Create"
        onClose={() => setNaming(false)}
        onSubmit={(name) =>
          run("create", "Schedule not created", async () => {
            const regular = workspace.templates.find((template) => template.id === workspace.regularTemplateId);
            const created = await saveTemplate({ name, kind: "SPECIAL", blocks: (regular?.blocks ?? []).map(plain) });
            setSelectedId(created.id);
          }, "Schedule created")
        }
      />
    </>
  );
}

function BlockSheet({ block, blocks, busy, onClose, onSave, onDelete }: {
  block: Block | "new" | null;
  blocks: Block[];
  busy: boolean;
  onClose: () => void;
  onSave: (block: Block) => void;
  onDelete?: () => void;
}) {
  const [form, setForm] = useState<BlockForm>(() => blockForm(block, blocks));
  const problem = formProblem(form);
  const set = (changes: Partial<BlockForm>) => setForm((current) => ({ ...current, ...changes }));

  return (
    <Sheet open={block !== null} onClose={onClose} title={block === "new" ? "Add a time" : "Edit time"}>
      <SegmentedControl segments={blockKinds} value={form.kind} onChange={(kind) => set({ kind })} />
      {form.kind === "PERIOD" ? (
        <ChipGroup values={periods} selected={[form.periodNumber as (typeof periods)[number]]} onToggle={(periodNumber) => set({ periodNumber })} />
      ) : (
        <TextField accessibilityLabel="Name" placeholder="Testing, assembly…" maxLength={48} value={form.label} onChangeText={(label) => set({ label })} />
      )}
      <DateTimePicker label="Starts" mode="time" value={clockToDate(form.startTime)} onChange={(date) => set({ startTime: dateToClock(date) })} />
      <DateTimePicker label="Ends" mode="time" value={clockToDate(form.endTime)} onChange={(date) => set({ endTime: dateToClock(date) })} />
      <Txt variant="caption" tone={problem ? "destructive" : "muted"}>
        {problem ?? `${durationMinutes(form.startTime, form.endTime)} minutes`}
      </Txt>
      <Button
        title="Save"
        loading={busy}
        disabled={!!problem}
        onPress={() => {
          const periodNumber = form.kind === "PERIOD" ? Number(form.periodNumber) : null;
          onSave({
            periodNumber,
            label: periodNumber === null ? form.label.trim() : `Period ${periodNumber}`,
            startTime: form.startTime,
            endTime: form.endTime,
          });
        }}
      />
      {onDelete ? <Button title="Remove" variant="ghost" disabled={busy} onPress={onDelete} /> : null}
    </Sheet>
  );
}

function SpecialDays({ templates, assignments }: { templates: Template[]; assignments: Workspace["monthAssignments"] }) {
  const applyTemplate = useMutation(api.schedule.dayPlans.applyTemplateToDate);
  const resetDate = useMutation(api.schedule.dayPlans.resetDateOverride);
  const { busy, run } = useTask();
  const [templateId, setTemplateId] = useState<TemplateId | null>(templates[0]?.id ?? null);
  const [date, setDate] = useState(() => new Date());

  function confirmRemove({ name, dateKeys }: DayRun) {
    const many = dateKeys.length > 1;
    Alert.alert(`Remove ${name}?`, `${runName(dateKeys)} ${many ? "go" : "goes"} back to the usual schedule.`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          void run("remove", "Day not changed", async () => {
            for (const dateKey of dateKeys) await resetDate({ dateKey });
          }),
      },
    ]);
  }

  return (
    <>
      <Section title="Set a day">
        <ChipGroup
          values={templates.map((template) => template.id)}
          labels={Object.fromEntries(templates.map((template) => [template.id, template.name])) as Record<TemplateId, string>}
          selected={templateId ? [templateId] : []}
          onToggle={setTemplateId}
        />
        <DateTimePicker label="Date" value={date} onChange={setDate} />
        <Button
          title="Set day"
          loading={busy === "apply"}
          disabled={!templateId}
          onPress={() => {
            if (!templateId) return;
            void run("apply", "Day not set", () => applyTemplate({ dateKey: format(date, "yyyy-MM-dd"), templateId }), "Day set");
          }}
        />
      </Section>
      <Section title="Coming up">
        {assignments.length ? <RowGroup>{dayRuns(assignments).map((days) => (
          <SettingsRow
            key={days.dateKeys[0]}
            icon={days.noSchool ? CalendarOff : Clock3}
            title={runName(days.dateKeys)}
            detail={days.name}
            trailing={
              <IconButton
                icon={X}
                label={`Remove ${days.name}, ${runName(days.dateKeys)}`}
                size="sm"
                variant="ghost"
                disabled={busy !== null}
                onPress={() => confirmRemove(days)}
              />
            }
          />
        ))}</RowGroup> : <Empty icon={Clock3} title="No special days" body="Every school day uses the regular bell times." />}
      </Section>
    </>
  );
}

type DayRun = { name: string; noSchool: boolean; dateKeys: string[] };

/** Back-to-back school days with the same plan, such as a break, become one row. */
function dayRuns(assignments: Workspace["monthAssignments"]) {
  const runs: DayRun[] = [];
  for (const { name, kind, dateKey } of assignments) {
    const last = runs[runs.length - 1];
    if (last?.name === name && nextSchoolDateKey(last.dateKeys[last.dateKeys.length - 1]!) === dateKey) last.dateKeys.push(dateKey);
    else runs.push({ name, noSchool: kind === "NO_SCHOOL", dateKeys: [dateKey] });
  }
  return runs;
}

function runName(dateKeys: string[]) {
  const first = dayName(dateKeys[0]!);
  return dateKeys.length > 1 ? `${first} – ${dayName(dateKeys[dateKeys.length - 1]!)}` : first;
}

function dayName(dateKey: string) {
  return format(new Date(`${dateKey}T12:00:00`), "EEE, MMM d");
}

function blockForm(block: Block | "new" | null, blocks: Block[]): BlockForm {
  if (block && block !== "new") {
    return {
      kind: block.periodNumber === null ? "CUSTOM" : "PERIOD",
      periodNumber: String(block.periodNumber ?? 1),
      label: block.periodNumber === null ? block.label : "",
      startTime: block.startTime,
      endTime: block.endTime,
    };
  }
  const used = new Set(blocks.map((item) => item.periodNumber));
  const lastEnd = blocks[blocks.length - 1]?.endTime;
  const startTime = lastEnd ? addMinutes(lastEnd, 4) : "08:55";
  return {
    kind: "PERIOD",
    periodNumber: periods.find((period) => !used.has(Number(period))) ?? "1",
    label: "",
    startTime,
    endTime: addMinutes(startTime, 50),
  };
}

function formProblem(form: BlockForm) {
  if (durationMinutes(form.startTime, form.endTime) <= 0) return "The end must be after the start.";
  if (form.kind === "CUSTOM" && !form.label.trim()) return "Give it a name.";
  return null;
}

function durationMinutes(startTime: string, endTime: string) {
  return clockMinutes(endTime) - clockMinutes(startTime);
}

function addMinutes(value: string, minutes: number) {
  const total = Math.min(clockMinutes(value) + minutes, 23 * 60 + 59);
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
