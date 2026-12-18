import { describe, expect, it } from "vitest";
import { advanceSnake, createSnakeGame, snakeSnapshot, steerSnake, tickMs, type SnakeGame } from "./snake-game";

function playing(width = 10, height = 8) {
  const game = createSnakeGame(width, height);
  game.status = "playing";
  game.food = 0;
  return game;
}

function advance(game: SnakeGame, ms: number, random = () => 0) {
  while (ms > 0) {
    const frame = Math.min(ms, 16);
    advanceSnake(game, frame, random);
    ms -= frame;
  }
}

describe("Snake cell movement", () => {
  it("buffers two turns without reversing, cutting a corner or adding travel", () => {
    const game = playing();
    advance(game, 60);
    steerSnake(game, "left");
    expect(game.turns).toEqual([]);
    steerSnake(game, "up");
    steerSnake(game, "left");
    steerSnake(game, "down");
    expect(game.turns).toEqual(["up", "left"]);
    advance(game, 120);
    expect(game.body).toEqual([46, 45, 44]);
    advance(game, 180);
    expect(game.body).toEqual([36, 46, 45]);
    advance(game, 180);
    expect(game.body).toEqual([35, 36, 46]);
    expect(game.move).toBeNull();
  });

  it.each([0, 8, 80])("rapid turns preserve the travel budget at score %i", score => {
    const game = playing(200, 40);
    const start = game.body[0];
    game.body = Array.from({ length: score + 3 }, (_, i) => start - i);
    for (let i = 0; i < 80; i++) {
      steerSnake(game, i % 2 ? "right" : "up");
      advanceSnake(game, 10);
    }
    const head = game.body[0];
    const cells = head % game.width - start % game.width +
      Math.floor(start / game.width) - Math.floor(head / game.width);
    expect(game.status).toBe("playing");
    expect(cells * tickMs(score) + (game.move?.elapsed ?? 0)).toBe(800);
  });

  it("freezes a partial move and queued turn while paused", () => {
    const game = playing();
    advance(game, 80);
    steerSnake(game, "up");
    game.status = "paused";
    const before = structuredClone(game);
    steerSnake(game, "left");
    expect(advanceSnake(game, 10000)).toBe(false);
    expect(game).toEqual(before);
    game.status = "playing";
    advance(game, 105);
    expect(game.body[0]).toBe(46);
    expect(game.move).toMatchObject({ to: 36, elapsed: 5 });
  });

  it("grows on arrival, keeps food free and spends leftover time at the new speed", () => {
    const game = playing();
    game.food = 46;
    advance(game, 175);
    expect(snakeSnapshot(game).score).toBe(0);
    expect(advanceSnake(game, 15, () => 0.55)).toBe(true);
    expect(game.body).toEqual([46, 45, 44, 43]);
    expect(game.body).not.toContain(game.food);
    expect(snakeSnapshot(game).score).toBe(1);
    expect(game.move).toEqual({ to: 47, elapsed: 10, duration: tickMs(1) });
    expect(tickMs(1)).toBeLessThan(tickMs(0));
  });

  it.each([
    ["left", 30, 1], ["right", 39, -1], ["up", 4, 10], ["down", 74, -10],
  ] as const)("stops at the %s wall without wrapping", (direction, head, offset) => {
    const game = playing();
    game.direction = direction;
    game.body = [head, head + offset, head + 2 * offset];
    expect(advanceSnake(game, 16)).toBe(true);
    expect(game.status).toBe("over");
    expect(game.body[0]).toBe(head);
    expect(game.move).toBeNull();
  });

  it("can enter a vacating tail but cannot enter the body", () => {
    const game = playing();
    game.body = [44, 34, 35, 45];
    advance(game, tickMs(1));
    expect(game.body).toEqual([45, 44, 34, 35]);
    game.body = [44, 34, 35, 45, 55];
    expect(advanceSnake(game, 1)).toBe(true);
    expect(game.status).toBe("over");
    expect(game.body[0]).toBe(44);
  });

  it("wins when the last free cell is eaten", () => {
    const game = playing(3, 2);
    game.body = [1, 0, 3, 4, 5];
    game.food = 2;
    advance(game, tickMs(2) + 20);
    expect(game.body).toEqual([2, 1, 0, 3, 4, 5]);
    expect(game.status).toBe("won");
    expect(game.move).toBeNull();
    expect(snakeSnapshot(game).score).toBe(3);
  });

  it("caps a stalled frame instead of skipping several cells", () => {
    const game = playing();
    expect(advanceSnake(game, 10000)).toBe(false);
    expect(game.move?.elapsed).toBe(50);
  });
});
