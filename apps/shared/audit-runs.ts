/** What a run compares; both the website's and the phone's audit rows fit. */
type RunEvent = {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  actorId?: string | null;
  impersonatedByUserId?: string | null;
};

export type AuditRun<T> = { lead: T; events: T[] };

const MAX_GAP_MS = 10 * 60_000;
/** Two in a row read fine as two rows. */
const MIN_RUN = 3;

function continues(previous: RunEvent, next: RunEvent) {
  const before = new Date(previous.createdAt);
  const after = new Date(next.createdAt);
  return (
    previous.action === next.action &&
    previous.entityType === next.entityType &&
    (previous.actorId ?? null) === (next.actorId ?? null) &&
    (previous.impersonatedByUserId ?? null) === (next.impersonatedByUserId ?? null) &&
    Math.abs(before.getTime() - after.getTime()) <= MAX_GAP_MS &&
    before.toDateString() === after.toDateString()
  );
}

/**
 * Groups one person doing the same thing over and over (saving eight class
 * periods, say) into a single run, so one edit doesn't fill a page of the log.
 * Nothing is dropped: every event stays in its run, in order.
 */
export function auditRuns<T extends RunEvent>(events: readonly T[]): AuditRun<T>[] {
  const runs: T[][] = [];
  for (const event of events) {
    const run = runs.at(-1);
    if (run && continues(run.at(-1)!, event)) run.push(event);
    else runs.push([event]);
  }
  return runs.flatMap((run) =>
    run.length >= MIN_RUN
      ? [{ lead: run[0]!, events: run }]
      : run.map((event) => ({ lead: event, events: [event] })),
  );
}
