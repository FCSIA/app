type Friday = { _id: string; date: number };
type Booking = {
  workshop: { title: string; sessions: { session: { startTime: string; flexFriday: Friday | null } }[] } | null;
};

/** The next Flex Friday, counting today's. */
export function nextFriday<T extends Friday>(fridays: readonly T[], now: Date = new Date()): T | undefined {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return fridays.filter((friday) => friday.date >= today.getTime()).sort((left, right) => left.date - right.date)[0];
}

/** What a student needs to know about the next Flex Friday: where they are going, or that they still have to pick. */
export function flexSummary(friday: Friday | undefined, bookings: readonly Booking[], clock: (time: string) => string) {
  if (!friday) return { title: "No Flex Friday scheduled", subtitle: undefined };
  const booked = bookings
    .flatMap(({ workshop }) => (workshop?.sessions ?? []).map(({ session }) => ({ session, title: workshop!.title })))
    .filter(({ session }) => session.flexFriday?._id === friday._id)
    .sort((left, right) => left.session.startTime.localeCompare(right.session.startTime));
  if (!booked.length) return { title: "Pick a workshop", subtitle: undefined };
  const more = booked.length > 1 ? ` · ${booked.length - 1} more` : "";
  return { title: booked[0]!.title, subtitle: `${clock(booked[0]!.session.startTime)}${more}` };
}
