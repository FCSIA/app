import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Circle, G, Path, Polyline } from "react-native-svg";
import { useTheme } from "@/lib/theme";
import { radii } from "@/lib/tokens";
import { startSnakeClock } from "~/apps/shared/snake/snake-clock";
import {
  advanceSnake,
  snakeSnapshot,
  steerSnake,
  type SnakeGame,
  type SnakeSnapshot,
} from "~/apps/shared/snake/snake-game";
import { snakePoints } from "~/apps/shared/snake/snake-motion";

const ROTATION = { right: 0, down: 90, left: 180, up: 270 };
/** How far a finger travels before it counts as a turn. */
const SWIPE = 14;

/** The playing field. A swipe anywhere on it turns the snake. */
export function SnakeBoard({
  game,
  playing,
  onChange,
  children,
}: {
  game: SnakeGame;
  playing: boolean;
  onChange: (snapshot: SnakeSnapshot) => void;
  children?: ReactNode;
}) {
  const { color } = useTheme();
  const [, setFrame] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const clock = startSnakeClock((elapsed) => {
      const changed = advanceSnake(game, elapsed);
      setFrame((frame) => frame + 1);
      if (changed) onChange(snakeSnapshot(game));
    });
    return () => clock.stop();
  }, [game, playing, onChange]);

  const origin = useRef({ x: 0, y: 0 });
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(playing)
        .minDistance(0)
        .onTouchesDown(({ allTouches: [touch] }) => {
          if (touch) origin.current = { x: touch.absoluteX, y: touch.absoluteY };
        })
        // Turning while the finger moves, and measuring again from there, lets one
        // continuous drag make several turns.
        .onTouchesMove(({ allTouches: [touch] }) => {
          if (!touch) return;
          const x = touch.absoluteX - origin.current.x;
          const y = touch.absoluteY - origin.current.y;
          if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE) return;
          origin.current = { x: touch.absoluteX, y: touch.absoluteY };
          steerSnake(game, Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up");
        }),
    [game, playing],
  );

  const squares = useMemo(() => {
    let d = "";
    for (let y = 0; y < game.height; y++) {
      for (let x = y % 2; x < game.width; x += 2) d += `M${x} ${y}h1v1h-1z`;
    }
    return d;
  }, [game.width, game.height]);
  const path = snakePoints(game);

  return (
    // A new detector each round: switching one from off to on misses the first swipe.
    <GestureDetector key={playing ? "playing" : "idle"} gesture={pan}>
      <View
        collapsable={false}
        accessible={playing}
        accessibilityLabel="Snake game. Swipe to turn."
        style={{ width: "100%", aspectRatio: game.width / game.height, borderRadius: radii.md, overflow: "hidden", backgroundColor: color("muted") }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${game.width} ${game.height}`}>
          <Path d={squares} fill={color("card")} opacity={0.55} />
          {game.status !== "won" ? (
            <Circle cx={(game.food % game.width) + 0.5} cy={Math.floor(game.food / game.width) + 0.5} r={0.3} fill={color("destructive")} />
          ) : null}
          <Polyline
            points={path.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="none"
            stroke={color("primary")}
            strokeWidth={0.82}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <G transform={`translate(${path[0].x} ${path[0].y}) rotate(${ROTATION[game.direction]})`}>
            <Circle cx={0.14} cy={-0.16} r={0.07} fill={color("primaryForeground")} />
            <Circle cx={0.14} cy={0.16} r={0.07} fill={color("primaryForeground")} />
          </G>
        </Svg>
        {children}
      </View>
    </GestureDetector>
  );
}
