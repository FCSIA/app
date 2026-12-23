import type { SnakeGame } from "./snake-game";

/** Only the two ends glide. Every corner stays at its cell center. */
export function snakePoints(game: SnakeGame) {
  const center = (cell: number) => ({
    x: cell % game.width + 0.5,
    y: Math.floor(cell / game.width) + 0.5,
  });
  const points = game.body.map(center);
  if (!game.move) return points;

  const progress = game.move.elapsed / game.move.duration;
  const glide = (from: typeof points[number], to: typeof points[number]) => ({
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
  });
  // Eating extends the head by one cell while the tail stays put.
  if (game.move.to !== game.food) {
    const tail = points.length - 1;
    points[tail] = glide(points[tail], points[tail - 1]);
  }
  points.unshift(glide(points[0], center(game.move.to)));
  return points;
}
