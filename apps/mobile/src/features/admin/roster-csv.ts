import type { RosterCsvPreview } from "~/apps/shared/roster/roster-csv";

export type CsvIssue = {
  row?: number;
  message: string;
};

export type CsvPreview<T> = {
  rows: T[];
  totalRows: number;
  invalidRows: number;
  /** Any issue holds back the whole file. */
  issues: CsvIssue[];
};

/** Flattens the shared roster review into what the upload screen shows. */
export function rosterPreview<T>(review: RosterCsvPreview<T>): CsvPreview<T> {
  return {
    rows: review.rows.flatMap((row) => (row.value === undefined || row.issues.length ? [] : [row.value])),
    totalRows: review.rows.length,
    invalidRows: review.rows.filter((row) => row.issues.length).length,
    issues: [
      ...review.issues.map((message) => ({ message })),
      ...review.rows.flatMap((row) => row.issues.map((message) => ({ row: row.line, message }))),
    ],
  };
}

export function buildStudentExportCsv(
  students: readonly {
    firstName: string;
    lastName: string;
    uniqueId: string;
    email: string;
    gradeLevel: number | null;
    major: string | null;
    minor: string | null;
  }[],
) {
  return buildCsv(
    ["first_name", "last_name", "student_id", "email", "grade_level", "major_pathway", "minor_pathway"],
    students.map((student) => [
      student.firstName,
      student.lastName,
      student.uniqueId,
      student.email,
      student.gradeLevel ?? "",
      student.major ?? "",
      student.minor ?? "",
    ]),
  );
}

export function buildCredentialsCsv(
  credentials: readonly {
    firstName: string;
    lastName: string;
    uniqueId: string;
    email: string;
    temporaryPassword: string;
  }[],
  idColumn: "student_id" | "administrator_id" = "student_id",
) {
  return buildCsv(
    ["first_name", "last_name", idColumn, "email", "temporary_password"],
    credentials.map((student) => [
      student.firstName,
      student.lastName,
      student.uniqueId,
      student.email,
      student.temporaryPassword,
    ]),
  );
}

function buildCsv(headers: readonly string[], rows: readonly (readonly (string | number)[])[]) {
  return [headers, ...rows]
    .map((row) => row.map((value) => escapeCsvCell(String(value))).join(","))
    .join("\r\n");
}

function escapeCsvCell(value: string) {
  const spreadsheetSafe = /^[\t ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${spreadsheetSafe.replace(/"/g, '""')}"`;
}
