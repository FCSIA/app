import {
  clockMinutes,
  lunchPeriodNumber,
  resolveLunchPeriod,
  schoolClockMinutes,
  schoolDateKey,
  weekdayForDateKey,
  type SchoolLunchPeriod,
  type SchoolWeekday,
} from "../school-time";

type OverlapEntry = { weekday: string; periodNumber: number; courseId?: string | null; className: string };
type OverlapBlock<Entry> = { kind: string; periodNumber: number | null; entry?: Entry | null };
type OverlapFriend<Entry = OverlapEntry> = {
  user: { _id: string };
  schedule?: { lunchPeriod?: SchoolLunchPeriod | null; entries: Entry[] } | null;
};

/** What someone does in one period: lunch, a class, or nothing filled in. */
export type FriendSlot<Entry> = { kind: "LUNCH" } | { kind: "CLASS"; entry: Entry } | null;
type EntryOf<Friend extends OverlapFriend> = NonNullable<Friend["schedule"]>["entries"][number];
export type Together = { classes: number; lunch: boolean };

/** Mirrors `resolveSchoolDay` for one friend against your day's blocks. */
function friendSlot<Friend extends OverlapFriend>(
  friend: Friend,
  block: { periodNumber: number | null },
  weekday: SchoolWeekday | null,
): FriendSlot<EntryOf<Friend>> {
  const schedule = friend.schedule;
  if (!schedule || block.periodNumber === null) return null;
  const lunch = resolveLunchPeriod(schedule.lunchPeriod ?? undefined, schedule.entries);
  if (lunch && lunchPeriodNumber(lunch) === block.periodNumber) return { kind: "LUNCH" };
  const samePeriod = schedule.entries.filter((entry) => entry.periodNumber === block.periodNumber);
  const entry = samePeriod.find((candidate) => candidate.weekday === weekday) ?? samePeriod[0];
  return entry ? { kind: "CLASS", entry } : null;
}

function sameSlot(mine: FriendSlot<OverlapEntry>, theirs: FriendSlot<OverlapEntry>) {
  if (!mine || !theirs) return false;
  if (mine.kind === "LUNCH" || theirs.kind === "LUNCH") return mine.kind === theirs.kind;
  const left = mine.entry;
  const right = theirs.entry;
  if (left.courseId || right.courseId) return left.courseId === right.courseId;
  return left.className.trim().toLocaleLowerCase() === right.className.trim().toLocaleLowerCase();
}

/** For each block of your day, which friends are with you and which are not. */
export function friendDayRows<
  Block extends OverlapBlock<OverlapEntry>,
  Friend extends OverlapFriend,
>(blocks: readonly Block[], friends: readonly Friend[], weekday: SchoolWeekday | null) {
  return blocks.map((block) => {
    const mine: FriendSlot<OverlapEntry> =
      block.kind === "LUNCH" ? { kind: "LUNCH" } : block.entry ? { kind: "CLASS", entry: block.entry } : null;
    const slots = friends.map((friend) => ({ friend, slot: friendSlot(friend, block, weekday) }));
    return {
      block,
      together: slots.filter(({ slot }) => sameSlot(mine, slot)),
      elsewhere: slots.filter(({ slot }) => !sameSlot(mine, slot)),
    };
  });
}

/** How much of the day each friend shares with you, by user id. */
export function countTogether(
  rows: ReadonlyArray<{ block: { kind: string }; together: ReadonlyArray<{ friend: { user: { _id: string } } }> }>,
) {
  const counts = new Map<string, Together>();
  for (const row of rows) {
    for (const { friend } of row.together) {
      const current = counts.get(friend.user._id) ?? { classes: 0, lunch: false };
      if (row.block.kind === "LUNCH") current.lunch = true;
      else current.classes += 1;
      counts.set(friend.user._id, current);
    }
  }
  return counts;
}

/** One line about a friend's day next to yours. */
export function togetherSummary(together: Together | undefined, dayName: string) {
  if (!together || (!together.classes && !together.lunch)) return `No overlap ${dayName}`;
  return [
    together.classes ? `${together.classes} ${together.classes === 1 ? "class" : "classes"} together` : null,
    together.lunch ? (together.classes ? "same lunch" : "Same lunch") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function schoolDayIsOver(blocks: ReadonlyArray<{ endTime: string }>, now: Date | number = new Date()) {
  const minutes = schoolClockMinutes(now);
  // A break has nothing left to finish, so it never counts as over.
  return blocks.length > 0 && blocks.every((block) => minutes >= clockMinutes(block.endTime));
}

/** The next school days' date keys, starting with today if it is one. */
export function upcomingSchoolDays(count: number, from: Date | number = new Date()) {
  const keys: string[] = [];
  const today = Date.parse(`${schoolDateKey(from)}T12:00:00.000Z`);
  for (let offset = 0; keys.length < count && offset < 14; offset += 1) {
    const key = new Date(today + offset * 86_400_000).toISOString().slice(0, 10);
    if (weekdayForDateKey(key)) keys.push(key);
  }
  return keys;
}
