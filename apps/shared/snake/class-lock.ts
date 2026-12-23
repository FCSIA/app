import { clockMinutes } from "../school-time";

export type ClassLock = { label: string; endTime: string; joke: string };

const studentJokes = [
  "The snake is in class too. It's taking notes. Without hands.",
  "The snake has been sent to the front office. It'll be back after the bell.",
  "Cold-blooded, not rule-breaking. The snake will wait.",
  "Even snakes have an attendance policy.",
  "Your teacher can see your face right now. It's the face of someone looking for Snake.",
  "Sssh. The snake is studying for the same test you are.",
  "The snake is hibernating until the bell. Highly recommend paying attention instead.",
];
const staffJokes = [
  "Shouldn't you be teaching? The snake won't tell anyone.",
  "The students are watching. Probably for the snake.",
  "Lead by example. The snake is.",
];

/** Stable per class block, so the joke doesn't change on every minute tick. */
function pick(lines: string[], seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return lines[Math.abs(hash) % lines.length];
}

type Block = {
  key: string;
  kind: string;
  displayLabel: string;
  startTime: string;
  endTime: string;
  entry?: { courseId?: unknown; className: string } | null;
};

/**
 * The class period happening now, if Snake should be closed for it. Students
 * with a saved schedule keep their free periods; everyone else is locked out
 * during every class period. Lunch, passing time, and days off stay open.
 */
export function classLockFor(blocks: readonly Block[], minutes: number, dateKey: string, staff: boolean): ClassLock | null {
  const hasClass = (entry: Block["entry"]) => !!entry && (!!entry.courseId || !!entry.className.trim());
  // A saved schedule with no classes in it tells us nothing about free periods.
  const knowsFreePeriods = blocks.some(block => hasClass(block.entry));
  const block = blocks.find(block =>
    block.kind === "PERIOD" && (!knowsFreePeriods || hasClass(block.entry)) &&
    clockMinutes(block.startTime) <= minutes && minutes < clockMinutes(block.endTime));
  if (!block) return null;
  return {
    label: block.entry?.className.trim() || block.displayLabel,
    endTime: block.endTime,
    joke: pick(staff ? staffJokes : studentJokes, `${dateKey}:${block.key}`),
  };
}
