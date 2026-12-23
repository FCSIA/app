/** A saved time such as "13:30" as a date today, for the phone's time picker. */
export function clockToDate(clock: string) {
  const [hours, minutes] = clock.split(":").map(Number);
  const date = new Date();
  date.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return date;
}

/** The other way round. */
export function dateToClock(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
