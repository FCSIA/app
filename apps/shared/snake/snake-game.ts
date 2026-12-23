export type Direction = "up" | "down" | "left" | "right";
export type SnakeStatus = "ready" | "playing" | "paused" | "over" | "won";
export type SnakeSnapshot = { food: number; score: number; status: SnakeStatus };
export type SnakeGame = {
  width: number;
  height: number;
  // Head first. The body and food use the same row-major cells as the board.
  body: number[];
  food: number;
  status: SnakeStatus;
  direction: Direction;
  turns: Direction[];
  move: { to: number; elapsed: number; duration: number } | null;
};

const opposite: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };
export const tickMs = (score: number) => Math.round(80 + 100 * Math.exp(-score / 8));
const scoreOf = (game: SnakeGame) => game.body.length - 3;

export function snakeSnapshot(game: SnakeGame): SnakeSnapshot {
  return { food: game.food, score: scoreOf(game), status: game.status };
}

export function createSnakeGame(width: number, height: number): SnakeGame {
  const head = Math.floor(height / 2) * width + Math.floor(width / 2);
  return {
    width, height, body: [head, head - 1, head - 2], food: head + 3,
    direction: "right", turns: [], move: null, status: "ready",
  };
}

export function steerSnake(game: SnakeGame, direction: Direction) {
  if (game.status !== "playing") return;
  const last = game.turns.at(-1) ?? game.direction;
  if (direction === last || direction === opposite[last] || game.turns.length >= 2) return;
  game.turns.push(direction);
}

function nextCell({ body: [head], width, height, direction }: SnakeGame) {
  switch (direction) {
    case "up": return head >= width ? head - width : null;
    case "down": return head + width < width * height ? head + width : null;
    case "left": return head % width > 0 ? head - 1 : null;
    case "right": return head % width < width - 1 ? head + 1 : null;
  }
}

function land(game: SnakeGame, cell: number, random: () => number) {
  game.body.unshift(cell);
  if (cell !== game.food) {
    game.body.pop();
    return;
  }

  const occupied = new Set(game.body);
  const free = [];
  for (let i = 0; i < game.width * game.height; i++) {
    if (!occupied.has(i)) free.push(i);
  }
  if (free.length === 0) game.status = "won";
  else game.food = free[Math.floor(random() * free.length)];
}

/** Spend elapsed time on one cell at a time. Only a cell center can start a turn. */
export function advanceSnake(game: SnakeGame, elapsedMs: number, random = Math.random): boolean {
  if (game.status !== "playing") return false;
  const length = game.body.length;
  let remaining = Math.min(50, elapsedMs);
  while (remaining > 0 && game.status === "playing") {
    if (!game.move) {
      game.direction = game.turns.shift() ?? game.direction;
      const to = nextCell(game);
      // The last cell vacates as the head enters it. Food is always on a free cell.
      if (to === null || game.body.slice(0, -1).includes(to)) {
        game.status = "over";
        break;
      }
      game.move = { to, elapsed: 0, duration: tickMs(scoreOf(game)) };
    }
    const move = game.move;
    const untilCenter = move.duration - move.elapsed;
    if (remaining < untilCenter) {
      move.elapsed += remaining;
      break;
    }
    remaining -= untilCenter;
    land(game, move.to, random);
    game.move = null;
  }
  return game.body.length !== length || game.status !== "playing";
}
