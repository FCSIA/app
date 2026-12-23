import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { useIsFocused } from "expo-router/react-navigation";
import { useNavigation } from "expo-router";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play } from "lucide-react-native";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Button, Card, FilterChip, PressableScale, Section, Txt } from "@/components/ui";
import { SnakeBoard } from "@/features/snake/snake-board";
import { useClassLock } from "@/features/snake/use-class-lock";
import { useCurrentUser } from "@/lib/auth";
import { useMutation, useQuery } from "@/lib/convex-react";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { formatClockTime } from "~/apps/shared/school-time";
import { createSnakeGame, snakeSnapshot, steerSnake, type Direction, type SnakeStatus } from "~/apps/shared/snake/snake-game";

const MODES = [
  { id: "small", label: "Small", width: 10, height: 8 },
  { id: "medium", label: "Medium", width: 16, height: 10 },
  { id: "large", label: "Large", width: 20, height: 12 },
  { id: "extra-large", label: "Extra large", width: 24, height: 16 },
] as const;
type Mode = (typeof MODES)[number]["id"];

export default function SnakeScreen() {
  const user = useCurrentUser();
  const focused = useIsFocused();
  const navigation = useNavigation();
  const [mode, setMode] = useState<Mode>("medium");
  const [game, setGame] = useState(() => createSnakeGame(16, 10));
  const [snapshot, setSnapshot] = useState(() => snakeSnapshot(game));
  const [saveFailed, setSaveFailed] = useState(false);
  const submit = useMutation(api.dashboard.snake.submit);
  const leaderboard = useQuery(api.dashboard.snake.leaderboard, { mode });
  const lock = useClassLock();
  const { score, status } = snapshot;
  const finished = status === "over" || status === "won";
  const playing = status === "playing";

  function setStatus(next: SnakeStatus) {
    game.status = next;
    setSnapshot(snakeSnapshot(game));
  }

  function newGame(id: Mode, next: SnakeStatus) {
    const { width, height } = MODES.find((item) => item.id === id)!;
    const fresh = createSnakeGame(width, height);
    fresh.status = next;
    setMode(id);
    setGame(fresh);
    setSnapshot(snakeSnapshot(fresh));
    setSaveFailed(false);
  }

  function save() {
    setSaveFailed(false);
    submit({ mode, score }).catch(() => setSaveFailed(true));
  }

  useEffect(() => {
    if (finished && score > 0) save();
    // One save per finished game; the mode can't change while it is on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, game]);

  // Leaving the page, the app, or free time pauses the game.
  useEffect(() => {
    const pause = () => {
      if (game.status !== "playing") return;
      game.status = "paused";
      setSnapshot(snakeSnapshot(game));
    };
    if (!focused || lock) pause();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") pause();
    });
    return () => subscription.remove();
  }, [focused, lock, game]);

  // A swipe that starts at the left edge must turn the snake, not open the menu.
  useEffect(() => {
    navigation.setOptions({ swipeEnabled: !playing });
  }, [navigation, playing]);

  return (
    <Screen title="Snake" scrollEnabled={!playing}>
      {lock ? (
        <Card style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl }}>
          <Txt variant="section" style={{ textAlign: "center" }}>{lock.label} is in session</Txt>
          <Txt style={{ textAlign: "center" }}>{lock.joke}</Txt>
          <Txt variant="caption" tone="muted">
            Snake opens at {formatClockTime(lock.endTime, user?.use24HourTime ?? false)}
            {status === "paused" ? " · Your game is paused" : ""}
          </Txt>
        </Card>
      ) : (
        <>
          <View style={{ minHeight: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Txt variant="section">Score {score}</Txt>
            {playing ? <Button title="Pause" icon={Pause} size="sm" variant="secondary" onPress={() => setStatus("paused")} /> : null}
          </View>
          <SnakeBoard game={game} playing={playing} onChange={setSnapshot}>
            {playing ? null : (
              <View
                style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", gap: spacing.md, backgroundColor: "rgba(0, 0, 0, 0.55)" }}
              >
                {status !== "ready" ? (
                  <View style={{ alignItems: "center" }}>
                    <Txt variant="title" style={{ color: "#fff" }}>
                      {status === "paused" ? "Paused" : status === "won" ? "Board cleared" : "Game over"}
                    </Txt>
                    {finished ? (
                      <Txt style={{ color: "#fff" }}>{score} {score === 1 ? "point" : "points"}</Txt>
                    ) : null}
                  </View>
                ) : null}
                <Button
                  title={status === "paused" ? "Resume" : finished ? "Play again" : "Start"}
                  icon={Play}
                  onPress={() => (status === "paused" ? setStatus("playing") : newGame(mode, "playing"))}
                />
              </View>
            )}
          </SnakeBoard>
          {playing ? (
            <DirectionPad onTurn={(direction) => steerSnake(game, direction)} />
          ) : (
            <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>Swipe on the board or use the arrows to turn.</Txt>
          )}
          {saveFailed ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm }}>
              <Txt variant="caption" tone="muted">Score not saved.</Txt>
              <Button title="Retry" size="sm" variant="ghost" onPress={save} />
            </View>
          ) : null}
        </>
      )}

      {playing ? null : (
        <>
          <View style={{ gap: 6 }}>
            <Txt variant="caption" tone="muted">Board size</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {MODES.map((item) => (
                <FilterChip
                  key={item.id}
                  label={item.label}
                  selected={item.id === mode}
                  onPress={() => {
                    if (item.id !== mode) newGame(item.id, "ready");
                  }}
                />
              ))}
            </View>
          </View>
          <View style={{ marginTop: spacing.sm }}>
            <Section title="School leaderboard">
              <DataBoundary data={leaderboard} emptyTitle="No scores yet">
                {(scores) => (
                  <View>
                    {scores.map((entry, index) => (
                      <View key={`${entry.name}-${index}`} style={{ minHeight: 38, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                        <Txt tone="muted" style={{ width: 22 }}>{index + 1}</Txt>
                        <Txt numberOfLines={1} style={{ flex: 1, fontWeight: entry.isYou ? "700" : "400" }}>
                          {entry.name}{entry.isYou ? " (you)" : ""}
                        </Txt>
                        <Txt style={{ fontWeight: "500" }}>{entry.score}</Txt>
                      </View>
                    ))}
                  </View>
                )}
              </DataBoundary>
            </Section>
          </View>
        </>
      )}
    </Screen>
  );
}

function DirectionPad({ onTurn }: { onTurn: (direction: Direction) => void }) {
  const { color } = useTheme();
  const key = (direction: Direction, Icon: typeof ArrowUp) => (
    <PressableScale
      accessibilityLabel={`Turn ${direction}`}
      // Turns on touch, not on release, so there is no delay.
      onPressIn={() => onTurn(direction)}
      style={{ width: 60, height: 60, borderRadius: radii.pill, alignItems: "center", justifyContent: "center", backgroundColor: color("secondary") }}
    >
      <Icon size={22} color={color("foreground")} strokeWidth={1.75} />
    </PressableScale>
  );
  return (
    <View style={{ alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm }}>
      {key("up", ArrowUp)}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {key("left", ArrowLeft)}
        {key("down", ArrowDown)}
        {key("right", ArrowRight)}
      </View>
    </View>
  );
}
