export const WRAPPED_SCHEMA_VERSION = 1;

export type StudentSnapshotStatus = {
  state: "current" | "stale" | "missing";
  generatedAt: number | null;
};

export function summarizeWrappedStatus(schoolYear: number, students: Iterable<StudentSnapshotStatus>) {
  let eligibleUsers = 0;
  let generated = 0;
  let stale = 0;
  let latest: number | null = null;
  for (const student of students) {
    eligibleUsers++;
    if (student.state === "current") generated++;
    if (student.state === "stale") stale++;
    if (student.generatedAt !== null) latest = Math.max(latest ?? student.generatedAt, student.generatedAt);
  }
  return {
    schoolYear,
    schemaVersion: WRAPPED_SCHEMA_VERSION,
    eligibleUsers,
    generated,
    stale,
    missing: eligibleUsers - generated,
    latestGeneratedAt: latest === null ? null : new Date(latest).toISOString(),
  };
}
