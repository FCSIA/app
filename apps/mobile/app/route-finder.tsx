import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import { ArrowUpDown, ChevronsUpDown, Star, X } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { Button, Card, FilterChip, IconButton, PressableScale, Txt } from "@/components/ui";
import { useSchoolDays } from "@/features/dashboard/use-school-days";
import { ClassTimer, WalkTiming } from "@/features/route-finder/class-timer";
import { RoomPickerSheet } from "@/features/route-finder/room-picker-sheet";
import { RouteMap } from "@/features/route-finder/route-map";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { useMinute } from "@/lib/use-minute";
import { FLOORS, ROOM_LABELS, type Floor } from "~/apps/shared/route-finder/building-data";
import type { RoomOption } from "~/apps/shared/route-finder/room-search";
import { findPath, labelFor, labelForStair, type RouteResult } from "~/apps/shared/route-finder/router";
import {
  RECENT_ROUTES_KEY,
  SAVED_ROUTES_KEY,
  parseRouteList,
  routeEntryKey,
  withRecent,
  withSavedToggled,
  type RouteEntry,
} from "~/apps/shared/route-finder/saved-routes";

/** Where people ask the way to most, one tap away. */
const PLACES: readonly RoomOption[] = ["GYM", "Auditorium", "Xchange/Library", "Clinic", "Reception", "Mission Control"].flatMap((room) => {
  // The library is on two floors; the lower one is listed.
  const floor = FLOORS.find((candidate) => ROOM_LABELS[candidate].includes(room));
  return floor ? [{ room, floor }] : [];
});

const entryLabel = (route: RouteEntry) => `${route.fromKey} → ${route.toKey}`;

function storeRoutes(key: string, routes: RouteEntry[]) {
  // The lists are a convenience; the page works the same if they can't be kept.
  AsyncStorage.setItem(key, JSON.stringify(routes)).catch(() => {});
}

export default function RouteFinderScreen() {
  const params = useLocalSearchParams<{ to?: string; toFloor?: string }>();
  const { today } = useSchoolDays(useMinute());
  const scroll = useRef<ScrollView>(null);
  const resultTop = useRef(0);
  const [from, setFrom] = useState<RoomOption | null>(null);
  const [to, setTo] = useState<RoomOption | null>(null);
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [found, setFound] = useState<{ route: RouteResult; entry: RouteEntry } | null>(null);
  const [error, setError] = useState("");
  const [recents, setRecents] = useState<RouteEntry[]>([]);
  const [saved, setSaved] = useState<RouteEntry[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([AsyncStorage.getItem(RECENT_ROUTES_KEY), AsyncStorage.getItem(SAVED_ROUTES_KEY)])
      .then(([recent, kept]) => {
        if (!active) return;
        setRecents(parseRouteList(recent));
        setSaved(parseRouteList(kept));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // A link can name the destination; the student still says where they are.
  useEffect(() => {
    const floor = Number(params.toFloor) as Floor;
    if (params.to && FLOORS.includes(floor) && ROOM_LABELS[floor].includes(params.to)) {
      setTo({ room: params.to, floor });
    }
  }, [params.to, params.toFloor]);

  function find(entry: RouteEntry) {
    const route = findPath(entry.fromKey, entry.fromFloor, entry.toKey, entry.toFloor);
    if (route.error || route.path1.length < 2 || (!route.sameFloor && (route.path2?.length ?? 0) < 2)) {
      setFound(null);
      setError("No walkable route could be found between those two rooms. Try a different start or destination.");
      return;
    }
    setError("");
    setFound({ route, entry });
    const next = withRecent(recents, entry);
    setRecents(next);
    storeRoutes(RECENT_ROUTES_KEY, next);
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, resultTop.current - spacing.sm), animated: true }), 120);
  }

  /** Shows the way as soon as both ends are known. */
  function choose(nextFrom: RoomOption | null, nextTo: RoomOption | null) {
    setFrom(nextFrom);
    setTo(nextTo);
    setFound(null);
    setError("");
    if (!nextFrom || !nextTo) return;
    if (nextFrom.room === nextTo.room && nextFrom.floor === nextTo.floor) {
      setError("You’re already there. Choose two different rooms.");
      return;
    }
    find({ fromFloor: nextFrom.floor, fromKey: nextFrom.room, toFloor: nextTo.floor, toKey: nextTo.room });
  }

  function goTo(place: RoomOption) {
    choose(from, place);
    if (!from) setPicking("from");
  }

  function runAgain(entry: RouteEntry) {
    setFrom({ room: entry.fromKey, floor: entry.fromFloor });
    setTo({ room: entry.toKey, floor: entry.toFloor });
    find(entry);
  }

  function toggleSaved(entry: RouteEntry) {
    const next = withSavedToggled(saved, entry);
    setSaved(next);
    storeRoutes(SAVED_ROUTES_KEY, next);
  }

  const isSaved = !!found && saved.some((route) => routeEntryKey(route) === routeEntryKey(found.entry));

  return (
    <>
      <Screen title="Route Finder" ref={scroll}>
        <ClassTimer day={today} />
        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View style={{ flex: 1, minWidth: 0, gap: spacing.sm }}>
              <RoomButton label="From" dot="foreground" room={from} onPress={() => setPicking("from")} />
              <RoomButton label="To" dot="primary" room={to} onPress={() => setPicking("to")} />
            </View>
            <IconButton icon={ArrowUpDown} label="Swap start and destination" disabled={!from && !to} onPress={() => choose(to, from)} />
          </View>
          {error ? (
            <Txt variant="label" tone="destructive" accessibilityRole="alert">{error}</Txt>
          ) : null}
        </Card>

        {found ? null : (
          <View style={{ gap: spacing.md }}>
            <Txt variant="section" accessibilityRole="header">Go to</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {PLACES.map((place) => (
                <FilterChip key={place.room} label={labelFor(place.room, place.floor)} onPress={() => goTo(place)} />
              ))}
            </View>
          </View>
        )}

        <QuickRoutes title="Saved" routes={saved} onRun={runAgain} onRemove={toggleSaved} />
        <QuickRoutes title="Recent" routes={recents} onRun={runAgain} />

        {found ? (
          <View
            style={{ gap: spacing.md }}
            onLayout={(event) => {
              resultTop.current = event.nativeEvent.layout.y;
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt variant="section">{found.route.fromLabel} to {found.route.toLabel}</Txt>
                <Txt variant="caption" tone="muted">
                  {found.route.minutes} min walk · {found.route.meters} m
                  {found.route.sameFloor
                    ? ` · Floor ${found.route.fromFloor}`
                    : ` · ${labelForStair(found.route.stairNum!)} to Floor ${found.route.toFloor}`}
                </Txt>
                <WalkTiming day={today} minutes={found.route.minutes ?? 0} />
              </View>
              <Button
                title={isSaved ? "Saved" : "Save route"}
                icon={Star}
                size="sm"
                variant={isSaved ? "primary" : "secondary"}
                accessibilityState={{ selected: isSaved }}
                onPress={() => toggleSaved(found.entry)}
              />
            </View>
            <RouteSteps route={found.route} />
          </View>
        ) : null}
      </Screen>
      <RoomPickerSheet
        open={picking !== null}
        title={picking === "to" ? "Where are you going?" : "Where are you now?"}
        value={picking === "to" ? to : from}
        onChange={(room) => {
          if (picking === "to") choose(from, room);
          else choose(room, to);
        }}
        onClose={() => setPicking(null)}
      />
    </>
  );
}

function RoomButton({ label, dot, room, onPress }: { label: string; dot: "foreground" | "primary"; room: RoomOption | null; onPress: () => void }) {
  const { color, cardBorder } = useTheme();
  return (
    <PressableScale
      accessibilityLabel={room ? `${label}: ${labelFor(room.room, room.floor)}, floor ${room.floor}` : `${label}: choose a room`}
      onPress={onPress}
      style={{
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.pill,
        borderWidth: cardBorder,
        borderColor: color("input"),
        backgroundColor: color("secondary"),
      }}
    >
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color(dot) }} />
      <Txt numberOfLines={1} variant="label" tone="muted" style={{ minWidth: 36 }}>{label}</Txt>
      <Txt numberOfLines={1} tone={room ? "default" : "muted"} style={{ flex: 1, fontWeight: room ? "600" : "400" }}>
        {room ? labelFor(room.room, room.floor) : "Search any room"}
      </Txt>
      {room ? <Txt variant="caption" tone="muted">Floor {room.floor}</Txt> : null}
      <ChevronsUpDown size={15} color={color("mutedForeground")} strokeWidth={1.75} />
    </PressableScale>
  );
}

function QuickRoutes({
  title,
  routes,
  onRun,
  onRemove,
}: {
  title: string;
  routes: RouteEntry[];
  onRun: (route: RouteEntry) => void;
  onRemove?: (route: RouteEntry) => void;
}) {
  if (routes.length === 0) return null;
  return (
    <View style={{ gap: spacing.md }}>
      <Txt variant="section" accessibilityRole="header">{title}</Txt>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {routes.map((route) => (
          <View key={routeEntryKey(route)} style={{ flexDirection: "row", alignItems: "center" }}>
            <FilterChip label={entryLabel(route)} onPress={() => onRun(route)} />
            {onRemove ? (
              <IconButton icon={X} size="xs" variant="ghost" label={`Remove saved route ${entryLabel(route)}`} onPress={() => onRemove(route)} />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function RouteSteps({ route }: { route: RouteResult }) {
  if (route.sameFloor) {
    return <RouteMap floor={route.fromFloor} points={route.path1} labels={["Start", "Destination"]} />;
  }
  const stair = labelForStair(route.stairNum!);
  return (
    <View style={{ gap: spacing.lg }}>
      <Step number={1} title={`${route.fromLabel} to ${stair}`} floor={route.fromFloor} />
      <RouteMap floor={route.fromFloor} points={route.path1} labels={["You are here", stair]} />
      <Step number={2} title={`Take ${stair} ${route.toFloor > route.fromFloor ? "up" : "down"} to Floor ${route.toFloor}`} />
      <Step number={3} title={`${stair} to ${route.toLabel}`} floor={route.toFloor} />
      <RouteMap floor={route.toFloor} points={route.path2!} labels={[stair, "Destination"]} />
    </View>
  );
}

function Step({ number, title, floor }: { number: number; title: string; floor?: Floor }) {
  const { color } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}>
        <Txt variant="caption" maxFontSizeMultiplier={1} style={{ fontWeight: "600" }}>{number}</Txt>
      </View>
      <Txt variant="label" style={{ flex: 1 }}>{title}</Txt>
      {floor ? <Txt variant="caption" tone="muted">Floor {floor}</Txt> : null}
    </View>
  );
}
