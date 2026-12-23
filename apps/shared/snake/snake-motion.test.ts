import { describe, expect, it } from "vitest";
import { advanceSnake, createSnakeGame, steerSnake, tickMs } from "./snake-game";
import { snakePoints } from "./snake-motion";

describe("Snake grid alignment", () => {
  it.each([[10, 8], [16, 10], [20, 12], [24, 16]])(
    "stays centered through a mid-cell turn and wall collision on %i × %i",
    (width, height) => {
      for (const delay of [1, 60, 90, 179]) {
        const game = createSnakeGame(width, height);
        game.status = "playing";
        for (let ms = 0; ms < delay; ms += 16) advanceSnake(game, Math.min(16, delay - ms));
        steerSnake(game, "down");
        for (let frame = 0; frame < 150 && game.status === "playing"; frame++) {
          advanceSnake(game, 16);
          const points = snakePoints(game);
          for (let i = 1; i < points.length; i++) {
            const a = points[i - 1];
            const b = points[i];
            // Even between frames, every segment runs along a cell centerline.
            expect((a.x === b.x && a.x % 1 === 0.5) || (a.y === b.y && a.y % 1 === 0.5)).toBe(true);
          }
        }
        expect(game.status).toBe("over");
        expect(snakePoints(game)).toEqual([0, 1, 2].map(i => ({
          x: width / 2 + 1.5, y: height - 0.5 - i,
        })));
      }
    },
  );

  it("glides the ends on the same clock and holds the tail still during growth", () => {
    const game = createSnakeGame(10, 8);
    game.status = "playing";
    const halfStep = () => {
      advanceSnake(game, tickMs(0) / 4);
      advanceSnake(game, tickMs(0) / 4);
    };
    halfStep();
    expect(snakePoints(game)[0]).toEqual({ x: 6, y: 4.5 });
    expect(snakePoints(game).at(-1)).toEqual({ x: 4, y: 4.5 });
    halfStep();
    game.food = 47;
    const tail = snakePoints(game).at(-1);
    halfStep();
    expect(snakePoints(game).at(-1)).toEqual(tail);
    halfStep();
    expect(snakePoints(game).at(-1)).toEqual(tail);
    expect(snakePoints(game)[0]).toEqual({ x: 7.5, y: 4.5 });
  });
});
