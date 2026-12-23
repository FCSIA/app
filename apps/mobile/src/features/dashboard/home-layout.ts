import { normalizeDashboardLayout, type dashboardWidgetIds } from "~/apps/shared/dashboard-layout";

/** Home's sections by the website's own names, so one saved layout works on both. What is new comes first. */
export const HOME_WIDGETS = ["my-clubs", "announcements", "flex-friday", "calendar", "fun-fact"] as const satisfies readonly (typeof dashboardWidgetIds)[number][];

export type HomeWidgetId = (typeof HOME_WIDGETS)[number];

export const DEFAULT_HOME_WIDGETS: readonly HomeWidgetId[] = HOME_WIDGETS;

export const HOME_WIDGET_LABELS: Record<HomeWidgetId, string> = {
  "my-clubs": "Clubs",
  announcements: "Announcements",
  "flex-friday": "Flex Friday",
  calendar: "Coming up",
  "fun-fact": "Fun fact",
};

const HOME_WIDGET_IDS = new Set<string>(HOME_WIDGETS);

function isHomeWidget(id: string): id is HomeWidgetId {
  return HOME_WIDGET_IDS.has(id);
}

/** The sections to show: the saved ones the phone has, or the usual ones when none are saved. */
export function resolveHomeLayout(saved?: readonly string[] | null): HomeWidgetId[] {
  const known = normalizeDashboardLayout(saved ?? []).filter(isHomeWidget);
  return known.length ? known : [...DEFAULT_HOME_WIDGETS];
}

/** What to save: the phone's order, keeping the sections and notes only the website shows. */
export function mergeHomeLayout(next: readonly HomeWidgetId[], saved?: readonly string[] | null) {
  return [...(saved ?? []).filter((id) => !isHomeWidget(id)), ...next];
}

export function moveHomeWidget(layout: readonly HomeWidgetId[], from: number, to: number) {
  if (from < 0 || from >= layout.length || to < 0 || to >= layout.length || from === to) {
    return [...layout];
  }
  const next = [...layout];
  const [widget] = next.splice(from, 1);
  next.splice(to, 0, widget!);
  return next;
}
