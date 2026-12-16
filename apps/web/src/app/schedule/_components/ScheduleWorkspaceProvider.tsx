"use client";

import { hasAnyRole, isAdmin } from "~/apps/shared/roles";
import {
  createContext,
  use,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "@/lib/convex-react";
import type { CourseSummary } from "@/components/courses/types";
import type {
  ScheduleSearchResult,
  ScheduleLunchPeriod,
  ScheduleWeekday,
  SchoolDayBlock,
  StudentScheduleDraftEntry,
  StudentScheduleRecord,
} from "@/components/schedule/types";
import { useToast } from "@/hooks/use-toast";
import { useCurrentUser } from "@/lib/auth";
import type { ImportedScheduleRow } from "@/lib/schedule-ocr";
import { api } from "~/apps/convex/src/_generated/api";
import {
  DEFAULT_LUNCH_PERIOD,
  lunchPeriodNumber,
  schoolDateKey,
} from "~/apps/shared/school-time";
import type { ScheduleDraftState, ScheduleTabState } from "../_types";
import {
  isScheduleDraftDirty,
  moveClassesToFormerLunchPeriod,
  mergeImportedSchedule,
  replaceScheduleEntry,
  resolveScheduleTab,
  type ScheduleClassSelection,
} from "../_utils";

const EMPTY_BLOCKS: SchoolDayBlock[] = [];
const EMPTY_COURSES: CourseSummary[] = [];
const EMPTY_SEARCH_RESULTS: ScheduleSearchResult[] = [];
function fromSaved(source: ScheduleDraftState["source"]): ScheduleDraftState {
  return {
    source,
    entries: source?.entries ?? [],
    isPublic: source?.isPublic ?? false,
    lunchPeriod: source ? source.lunchPeriod : DEFAULT_LUNCH_PERIOD,
  };
}

function useScheduleWorkspaceValue(initialSearch: string, user: ReturnType<typeof useCurrentUser>) {
  const { isAuthenticated } = useConvexAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const incomingRequestsRef = useRef<HTMLDivElement | null>(null);

  const canEditOwnSchedule = hasAnyRole(user, ["STUDENT"]);
  const canManageBlocks = isAdmin(user);
  const requestedTab = searchParams?.get("tab") ?? null;
  const requestedSection = searchParams?.get("section") ?? null;

  const [tabState, setTabState] = useState<ScheduleTabState>(() => ({
    requestedTab,
    canEditOwnSchedule,
    canManageBlocks,
    activeTab: resolveScheduleTab(
      requestedTab,
      canEditOwnSchedule,
      canManageBlocks,
    ),
  }));
  const [selectedDateKey, setSelectedDateKey] = useState(schoolDateKey);
  const [adminWeekday, setAdminWeekday] = useState<ScheduleWeekday>("MONDAY");
  const [search, setSearch] = useState(() => initialSearch);
  const deferredSearch = useDeferredValue(search);
  const normalizedDeferredSearch = deferredSearch.trim();
  const [scheduleDraft, setScheduleDraft] = useState(() => fromSaved(undefined));
  const [acknowledged, setAcknowledged] = useState<{
    previous: string | null;
    saved: StudentScheduleRecord;
  }>();
  const [creatingDay, setCreatingDay] = useState<ScheduleWeekday | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const activeActions = useRef(new Set<string>());
  const [pendingActions, setPendingActions] = useState<ReadonlySet<string>>(() => new Set());
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const [draftAdminBlocks, setDraftAdminBlocks] = useState<
    Record<string, SchoolDayBlock>
  >({});

  const queriedData = useQuery(
    api.schedule.dashboard.get,
    isAuthenticated ? { dateKey: selectedDateKey } : "skip",
  );
  const previousDataRef = useRef(queriedData);
  useEffect(() => {
    if (queriedData !== undefined) previousDataRef.current = queriedData;
  }, [queriedData]);
  const data = isAuthenticated
    ? (queriedData ?? previousDataRef.current)
    : undefined;
  const courses =
    useQuery(
      api.courses.catalog.list,
      isAuthenticated ? { limit: 200 } : "skip",
    ) ?? EMPTY_COURSES;
  const incoming = data?.mySchedule;
  // The mutation can settle while the newly selected date still shows the
  // previous query. Only bridge that exact revision until live data catches up.
  const awaitingEcho = acknowledged && (incoming?.revision ?? null) === acknowledged.previous;
  const sourceSchedule = awaitingEcho ? acknowledged.saved : incoming;
  if (acknowledged && !awaitingEcho) setAcknowledged(undefined);

  const saving = pendingActions.has("save-schedule");
  let visibleDraft = scheduleDraft;
  let hasScheduleConflict = false;
  if (!saving && sourceSchedule !== undefined && scheduleDraft.source !== sourceSchedule) {
    const sameBase = sourceSchedule && sourceSchedule.id === scheduleDraft.source?.id
      && !isScheduleDraftDirty({ source: scheduleDraft.source, ...sourceSchedule });
    if (sameBase) {
      visibleDraft = { ...scheduleDraft, source: sourceSchedule };
    } else if (!isScheduleDraftDirty(scheduleDraft) ||
        !isScheduleDraftDirty({ ...scheduleDraft, source: sourceSchedule })) {
      visibleDraft = fromSaved(sourceSchedule);
    } else {
      hasScheduleConflict = true;
    }
    if (visibleDraft !== scheduleDraft) setScheduleDraft(visibleDraft);
  }
  const { entries: scheduleEntries, isPublic, lunchPeriod } = visibleDraft;
  const resolveScheduleConflict = (choice: "saved" | "draft") => {
    if (!hasScheduleConflict) return;
    setScheduleDraft(current => choice === "saved"
      ? fromSaved(sourceSchedule)
      : { ...current, source: sourceSchedule });
  };

  let activeTab = tabState.activeTab;
  if (
    tabState.requestedTab !== requestedTab ||
    tabState.canEditOwnSchedule !== canEditOwnSchedule ||
    tabState.canManageBlocks !== canManageBlocks
  ) {
    activeTab = resolveScheduleTab(
      requestedTab,
      canEditOwnSchedule,
      canManageBlocks,
    );
    setTabState({
      requestedTab,
      canEditOwnSchedule,
      canManageBlocks,
      activeTab,
    });
  }

  const selectedTab = resolveScheduleTab(
    activeTab,
    canEditOwnSchedule,
    canManageBlocks,
  );
  const setActiveTab = (tab: string) => {
    const nextTab = resolveScheduleTab(tab, canEditOwnSchedule, canManageBlocks);
    setTabState((current) => ({ ...current, activeTab: nextTab }));
    const params = new URLSearchParams(searchParams?.toString());
    params.set("tab", nextTab);
    router.replace(`/schedule?${params}`, { scroll: false });
  };
  const setScheduleEntries = (
    value: SetStateAction<StudentScheduleDraftEntry[]>,
  ) => {
    setScheduleDraft((current) => ({
      ...current,
      entries: typeof value === "function" ? value(current.entries) : value,
    }));
  };
  const setIsPublic = (value: SetStateAction<boolean>) => {
    setScheduleDraft((current) => ({
      ...current,
      isPublic: typeof value === "function" ? value(current.isPublic) : value,
    }));
  };
  const setLunchPeriod = (nextLunchPeriod: ScheduleLunchPeriod) => {
    const targetPeriod = lunchPeriodNumber(nextLunchPeriod);
    const conflict = scheduleEntries.find(
      (entry) => entry.periodNumber === targetPeriod,
    );
    if (!lunchPeriod && conflict) {
      toast({
        title: `Period ${targetPeriod} still has a class`,
        description:
          "Remove or move that class before changing your lunch period.",
        variant: "destructive",
      });
      return false;
    }
    setScheduleDraft((current) => ({
      ...current,
      lunchPeriod: nextLunchPeriod,
      entries: current.lunchPeriod
        ? moveClassesToFormerLunchPeriod(
            current.entries,
            current.lunchPeriod,
            nextLunchPeriod,
          )
        : current.entries,
    }));
    return true;
  };

  useEffect(() => {
    if (selectedTab !== "friends" || requestedSection !== "requests") return;
    incomingRequestsRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  }, [data?.incomingRequests?.length, requestedSection, selectedTab]);

  const searchResults =
    useQuery(
      api.schedule.friends.search,
      isAuthenticated &&
        canEditOwnSchedule &&
        normalizedDeferredSearch.length >= 2
        ? { query: normalizedDeferredSearch, limit: 20 }
        : "skip",
    ) ?? EMPTY_SEARCH_RESULTS;
  const isSearching =
    canEditOwnSchedule &&
    normalizedDeferredSearch.length >= 2 &&
    searchResults.length === 0;
  const searchIsDeferred =
    canEditOwnSchedule && search.trim() !== normalizedDeferredSearch;

  const saveSchedule = useMutation(api.schedule.dashboard.save);
  const sendFriendRequest = useMutation(api.schedule.friends.sendRequest);
  const acceptFriendRequest = useMutation(api.schedule.friends.acceptRequest);
  const removeFriend = useMutation(api.schedule.friends.remove);
  const createBlock = useMutation(api.schedule.blocks.createBlock);
  const updateBlock = useMutation(api.schedule.blocks.updateBlock);
  const deleteBlock = useMutation(api.schedule.blocks.deleteBlock);

  const runScheduleAction = async <T,>(
    key: string,
    action: () => Promise<T>,
    successTitle: string,
  ) => {
    if (activeActions.current.has(key)) return;
    activeActions.current.add(key);
    setPendingActions(new Set(activeActions.current));
    try {
      const result = await action();
      toast({ title: successTitle });
      return result;
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "Request failed",
        variant: "destructive",
      });
    } finally {
      activeActions.current.delete(key);
      setPendingActions(new Set(activeActions.current));
    }
  };

  const handleSaveSchedule = () => {
    if (hasScheduleConflict || saving || visibleDraft.source === undefined) return;
    const expectedRevision = visibleDraft.source?.revision ?? null;
    if (!lunchPeriod) {
      toast({
        title: "Choose your lunch period",
        description:
          "Remove the class in Period 4 or Period 5, then choose that slot for lunch.",
        variant: "destructive",
      });
      return;
    }
    void (async () => {
      const savedSchedule = await runScheduleAction(
        "save-schedule",
        () =>
          saveSchedule({
            expectedRevision,
            isPublic,
            lunchPeriod,
            entries: scheduleEntries.map(
              ({ weekday, periodNumber, courseId, className }) => ({
                weekday,
                periodNumber,
                courseId,
                className,
              }),
            ),
          }),
        "Schedule saved",
      );
      if (!savedSchedule) return;
      setAcknowledged({ previous: expectedRevision, saved: savedSchedule });
      // Keep edits made while the mutation was in flight. Only the submitted
      // draft can be replaced by the server's normalized rows.
      setScheduleDraft(current => current === visibleDraft
        ? fromSaved(savedSchedule)
        : { ...current, source: savedSchedule });
    })();
  };

  const handleBulkSaveAdminBlocks = () => {
    setIsBulkEditing(false);
    if (!data?.blocks) return;

    void runScheduleAction(
      "save-admin-blocks",
      async () => {
        const promises = [];
        for (const block of data.blocks) {
          const draft = draftAdminBlocks[block.id];
          if (draft) {
            const hasChanged =
              draft.label !== block.label ||
              draft.startTime !== block.startTime ||
              draft.endTime !== block.endTime;
            if (hasChanged) {
              promises.push(
                updateBlock({
                  blockId: block.id,
                  label: draft.periodNumber ? undefined : draft.label,
                  startTime: draft.startTime,
                  endTime: draft.endTime,
                  kind: draft.periodNumber ? "PERIOD" : "CUSTOM",
                  periodNumber: draft.periodNumber ?? undefined,
                  weekday: draft.weekday,
                }),
              );
            }
          }
        }
        await Promise.all(promises);
        if (canEditOwnSchedule) {
          setActiveTab("my");
        }
      },
      "Blocks saved successfully",
    );
  };

  const blocks = data?.blocks ?? EMPTY_BLOCKS;
  const isScheduleDirty = isScheduleDraftDirty(visibleDraft);

  const updateScheduleEntry = (
    weekday: ScheduleWeekday,
    periodNumber: number,
    course: ScheduleClassSelection | null,
  ) => {
    setScheduleEntries((current) =>
      replaceScheduleEntry(current, weekday, periodNumber, course),
    );
  };

  const applyImportedSchedule = (rows: ImportedScheduleRow[]) => {
    setScheduleDraft((current) => ({
      ...current,
      ...mergeImportedSchedule(current.entries, current.lunchPeriod, rows),
    }));
    toast({
      title: "Schedule imported",
      description: "Review the classes, then save your schedule.",
    });
  };

  return {
    acceptFriendRequest,
    adminWeekday,
    applyImportedSchedule,
    blocks,
    canEditOwnSchedule,
    canManageBlocks,
    courses,
    createBlock,
    creatingDay,
    data,
    deleteBlock,
    deferredSearch,
    editingBlockId,
    handleSaveSchedule,
    incomingRequestsRef,
    isLoading:
      queriedData === undefined && previousDataRef.current === undefined,
    isPublic,
    isScheduleDirty,
    lunchPeriod,
    isSearching,
    normalizedDeferredSearch,
    pendingActions,
    hasScheduleConflict,
    resolveScheduleConflict,
    removeFriend,
    runScheduleAction,
    scheduleEntries,
    search,
    searchIsDeferred,
    searchResults,
    selectedTab,
    selectedDateKey,
    sendFriendRequest,
    setActiveTab,
    setAdminWeekday,
    setCreatingDay,
    setEditingBlockId,
    setIsPublic,
    setLunchPeriod,
    setSearch,
    setSelectedDateKey,
    updateBlock,
    updateScheduleEntry,
    user,
    isBulkEditing,
    setIsBulkEditing,
    draftAdminBlocks,
    setDraftAdminBlocks,
    handleBulkSaveAdminBlocks,
  };
}

type ScheduleWorkspaceValue = ReturnType<typeof useScheduleWorkspaceValue>;

const ScheduleWorkspaceContext = createContext<ScheduleWorkspaceValue | null>(
  null,
);

export function ScheduleWorkspaceProvider({
  children,
  initialSearch = '',
}: {
  children: ReactNode;
  initialSearch?: string;
}) {
  const user = useCurrentUser();
  return (
    <ViewerWorkspace key={user?._id ?? "signed-out"} user={user} initialSearch={initialSearch}>
      {children}
    </ViewerWorkspace>
  );
}

function ViewerWorkspace({ user, initialSearch, children }: {
  user: ReturnType<typeof useCurrentUser>;
  initialSearch: string;
  children: ReactNode;
}) {
  const value = useScheduleWorkspaceValue(initialSearch, user);
  return (
    <ScheduleWorkspaceContext.Provider value={value}>
      {children}
    </ScheduleWorkspaceContext.Provider>
  );
}

export function useScheduleWorkspace() {
  const value = use(ScheduleWorkspaceContext);
  if (!value)
    throw new Error(
      "useScheduleWorkspace must be used inside ScheduleWorkspaceProvider",
    );
  return value;
}
