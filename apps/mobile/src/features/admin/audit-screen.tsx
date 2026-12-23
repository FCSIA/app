import { useDeferredValue, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import type { FunctionReturnType } from "convex/server";
import { Search, ListFilter, X } from "lucide-react-native";
import { AppDetailHeader, Screen } from "@/components/screen";
import {
  Avatar,
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Empty,
  IconButton,
  PressableScale,
  RowGroup,
  Sheet,
  SkeletonList,
  Txt,
} from "@/components/ui";
import { AuditFiltersSheet, NO_AUDIT_FILTERS, type AuditFilterState } from "@/features/admin/audit-filters-sheet";
import { useClock } from "@/lib/clock";
import { useQuery, useStreamPaginatedQuery } from "@/lib/convex-react";
import { shortDate } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { layout, radii, rowInset, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import {
  AUDIT_CATEGORIES,
  auditActionLabel,
  auditCategory,
  auditMetaFields,
  auditPersonName,
  auditRecordLabel,
  auditRecordTitle,
  parseAuditSearch,
} from "~/apps/shared/audit";
import { auditRuns } from "~/apps/shared/audit-runs";
import { titleCaseEnum } from "~/apps/shared/labels";
import { displayName } from "~/apps/shared/user-name";

type AuditEvent = FunctionReturnType<typeof api.audit.events.listFilteredPage>["page"][number];
type AuditDetailEvent = NonNullable<FunctionReturnType<typeof api.audit.events.get>>;
type ActorScope = "ALL" | "USER" | "SYSTEM";

const PAGE_SIZE = 30;
const sourceFilters = [
  { label: "All activity", title: "Audit log", value: "ALL" },
  { label: "People", value: "USER" },
  { label: "System", value: "SYSTEM" },
] as const;

export function AuditScreen() {
  // A workshop's "View activity" link opens the log already narrowed to it.
  const link = useLocalSearchParams<{ audit_workshop?: string; audit_workshop_name?: string }>();
  const [workshop, setWorkshop] = useState(link.audit_workshop ? { id: link.audit_workshop, name: link.audit_workshop_name || "Workshop" } : null);
  const [search, setSearch] = useState("");
  const searchError = parseAuditSearch(search).error;
  // Half-typed quotes keep the last results instead of emptying the list.
  const [appliedSearch, setAppliedSearch] = useState("");
  const deferredSearch = useDeferredValue(appliedSearch.trim());
  const [actorScope, setActorScope] = useState<ActorScope>("ALL");
  const [filters, setFilters] = useState<AuditFilterState>(NO_AUDIT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<Id<"auditEvents"> | null>(null);

  const events = useStreamPaginatedQuery(
    api.audit.events.listFilteredPage,
    {
      advancedQuery: deferredSearch || undefined,
      actorScope: actorScope === "ALL" ? undefined : actorScope,
      categories: filters.categories.length ? filters.categories : undefined,
      actorId: filters.person?.id,
      actions: filters.action ? [filters.action] : undefined,
      entityType: filters.record?.type,
      recordId: filters.record?.id,
      startAt: filters.startAt,
      endAt: filters.endAt,
      workshopId: workshop?.id,
    },
    { initialNumItems: PAGE_SIZE },
  );
  const detail = useQuery(api.audit.events.get, selectedId ? { auditEventId: selectedId } : "skip");
  const hasMore = events.status === "CanLoadMore" || events.status === "LoadingMore";

  const applied = [
    workshop ? { label: workshop.name, remove: () => setWorkshop(null) } : null,
    filters.person ? { label: `By ${filters.person.name}`, remove: () => setFilters({ ...filters, person: undefined }) } : null,
    filters.action ? { label: auditActionLabel(filters.action), remove: () => setFilters({ ...filters, action: undefined }) } : null,
    filters.record ? { label: filters.record.name, remove: () => setFilters({ ...filters, record: undefined }) } : null,
    ...filters.categories.map((category) => ({
      label: AUDIT_CATEGORIES[category],
      remove: () => setFilters({ ...filters, categories: filters.categories.filter((item) => item !== category) }),
    })),
    filters.startAt || filters.endAt
      ? {
          label: `${filters.startAt ? shortDate(filters.startAt) : "Start"} – ${filters.endAt ? shortDate(filters.endAt) : "today"}`,
          remove: () => setFilters({ ...filters, startAt: undefined, endAt: undefined }),
        }
      : null,
  ].filter((item) => item !== null);
  const narrowed = applied.length > 0 || !!deferredSearch || actorScope !== "ALL";

  function changeSearch(value: string) {
    setSearch(value);
    if (!parseAuditSearch(value).error) setAppliedSearch(value);
  }

  function narrowTo(next: Partial<AuditFilterState>) {
    setFilters({ ...NO_AUDIT_FILTERS, ...next });
    setSelectedId(null);
  }

  return (
    <Screen
      header={
        <AppDetailHeader
          title="Audit log"
          menu={{ label: "Choose whose activity to see", options: sourceFilters, value: actorScope, onChange: setActorScope }}
          search={{ value: search, onChange: changeSearch, placeholder: "Search activity" }}
          action={
            <IconButton
              icon={ListFilter}
              label={applied.length ? `Filters, ${applied.length} on` : "Filters"}
              variant={applied.length ? "primary" : "ghost"}
              onPress={() => setFiltersOpen(true)}
            />
          }
        />
      }
      keyboardShouldPersistTaps="handled"
    >
      {searchError ? <Txt variant="caption" tone="destructive">{searchError}</Txt> : null}
      {applied.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {applied.map((item) => <AppliedFilter key={item.label} label={item.label} onRemove={item.remove} />)}
        </View>
      ) : null}

      {events.status === "LoadingFirstPage" ? (
        <SkeletonList count={6} />
      ) : events.results.length === 0 ? (
        <Empty
          icon={Search}
          title="No matching activity"
          body={hasMore ? "Load more to keep looking." : narrowed ? "Try fewer filters or a broader search." : "No activity has been recorded."}
        />
      ) : (
        <AuditList events={events.results} onOpen={setSelectedId} />
      )}
      {hasMore ? (
        <Button title="Load more" variant="secondary" loading={events.status === "LoadingMore"} onPress={() => events.loadMore(PAGE_SIZE)} />
      ) : null}

      <AuditFiltersSheet open={filtersOpen} filters={filters} onChange={setFilters} onClose={() => setFiltersOpen(false)} />
      <Sheet open={!!selectedId} onClose={() => setSelectedId(null)} title="Activity" snapPoints={["68%", "90%"]} scrollable>
        {detail === undefined ? (
          <SkeletonList count={4} />
        ) : detail === null ? (
          <Empty title="This record isn’t available" body="It may have been removed." />
        ) : (
          <AuditDetail event={detail} onNarrow={narrowTo} />
        )}
      </Sheet>
    </Screen>
  );
}

function AppliedFilter({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { color } = useTheme();
  return (
    <PressableScale
      accessibilityLabel={`Remove filter: ${label}`}
      onPress={onRemove}
      hitSlop={{ top: 6, bottom: 6 }}
      style={{ minHeight: 36, maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radii.pill, paddingHorizontal: spacing.md, backgroundColor: color("secondary") }}
    >
      <Txt variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Txt>
      <X size={13} color={color("mutedForeground")} />
    </PressableScale>
  );
}

function AuditList({ events, onOpen }: { events: readonly AuditEvent[]; onOpen: (id: Id<"auditEvents">) => void }) {
  const clock = useClock();
  const today = new Date().toDateString();
  const [openRuns, setOpenRuns] = useState<ReadonlySet<string>>(new Set());
  const rows = auditRuns(events).flatMap((run) =>
    run.events.length > 1 && !openRuns.has(run.lead.id)
      ? [{ event: run.lead, count: run.events.length }]
      : run.events.map((event) => ({ event, count: 1 })));

  return (
    <RowGroup inset={rowInset(36)}>
      {rows.map(({ event, count }) => {
        const action = auditActionLabel(event.action);
        const label = auditRecordLabel(event.entityType);
        const title = auditRecordTitle(event);
        const at = new Date(event.createdAt);
        return (
          <PressableScale
            key={event.id}
            accessibilityLabel={`${action}${count > 1 ? `, ${count} times,` : ""} by ${auditPersonName(event)}, ${title}`}
            accessibilityHint={count > 1 ? "Shows each one" : undefined}
            onPress={() => count > 1 ? setOpenRuns((current) => new Set(current).add(event.id)) : onOpen(event.id)}
            style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: layout.rowPadding }}
          >
            <Avatar person={event.actor} seed={event.actor?.id} name={auditPersonName(event)} size={36} />
            <View style={{ flex: 1, gap: layout.textGap }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Txt variant="label" numberOfLines={1} style={{ flex: 1 }}>{action}{count > 1 ? <Txt variant="label" tone="muted">{`  ${count}×`}</Txt> : null}</Txt>
              <Txt variant="caption" tone="muted">{at.toDateString() === today ? clock.time(at) : shortDate(event.createdAt)}</Txt>
            </View>
            <Txt variant="label" numberOfLines={1} style={{ fontWeight: "400" }}>{auditPersonName(event)} · {count > 1 || title === label ? label : `${label}: ${title}`}</Txt>
            </View>
          </PressableScale>
        );
      })}
    </RowGroup>
  );
}

function AuditDetail({ event, onNarrow }: { event: AuditDetailEvent; onNarrow: (filters: Partial<AuditFilterState>) => void }) {
  const clock = useClock();
  const { color } = useTheme();
  const fields = auditMetaFields(event);
  const label = auditRecordLabel(event.entityType);
  const title = auditRecordTitle(event);
  const affected = event.context?.person;
  const actor = event.actor;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.md }}>
        <Badge label={AUDIT_CATEGORIES[auditCategory(event.entityType, event.action)]} variant="dot" />
        <Txt variant="section">{auditActionLabel(event.action)}</Txt>
      </View>

      <View style={{ gap: spacing.lg }}>
        <DetailRow label="When" value={`${shortDate(event.createdAt)}, ${new Date(event.createdAt).getFullYear()} at ${clock.time(event.createdAt)}`} />
        <DetailRow label="Done by" value={auditPersonName(event)} detail={actor?.uniqueId} />
        <DetailRow label={label} value={title} detail={event.context?.subtitle ?? undefined} />
        {affected && affected.id !== actor?.id ? <DetailRow label="Person affected" value={displayName(affected)} detail={affected.uniqueId} /> : null}
        {fields.map((field) => <DetailRow key={field.key} label={field.label} value={formatValue(field.value)} />)}
      </View>

      <View style={{ gap: spacing.md }}>
        {actor ? (
          <Button title={`Everything by ${displayName(actor)}`} size="sm" variant="secondary" onPress={() => onNarrow({ person: { id: actor.id, name: displayName(actor) } })} />
        ) : null}
        <Button title="All actions like this" size="sm" variant="secondary" onPress={() => onNarrow({ action: event.action })} />
        {event.entityId ? (
          <Button title="History of this record" size="sm" variant="secondary" onPress={() => onNarrow({ record: { type: event.entityType, id: event.entityId!, name: title } })} />
        ) : null}
      </View>

      <Collapsible>
        <CollapsibleTrigger accessibilityLabel="Technical details">
          <Txt variant="caption" style={{ color: color("mutedForeground") }}>Technical details</Txt>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Txt variant="caption" tone="muted" selectable>
            {[event.action, `${event.entityType}${event.entityId ? ` ${event.entityId}` : ""}`, ...technicalRows(event.meta)].join("\n")}
          </Txt>
        </CollapsibleContent>
      </Collapsible>
    </View>
  );
}

function DetailRow({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <View style={{ gap: layout.textGap }}>
      <Txt variant="caption" tone="muted">{label}</Txt>
      <Txt selectable>{value}</Txt>
      {detail ? <Txt variant="caption" tone="muted" selectable numberOfLines={2}>{detail}</Txt> : null}
    </View>
  );
}

function technicalRows(meta: unknown) {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return [];
  return Object.entries(meta).map(([key, value]) => `${titleCaseEnum(key)}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatValue).join(", ");
  if (value === true) return "Yes";
  if (typeof value === "string") return /^[A-Z_]+$/.test(value) ? titleCaseEnum(value) : value;
  return typeof value === "number" ? String(value) : JSON.stringify(value);
}
