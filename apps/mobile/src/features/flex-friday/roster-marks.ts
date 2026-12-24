export type RosterMark<Status extends string = string> = { studentId: string; status: Status };

/** The marks after a tap: replaces the student's mark, or removes it when `status` is null. */
export function withMark<Mark extends RosterMark>(marks: Mark[], next: Mark | { studentId: Mark["studentId"]; status: null }): Mark[] {
  const others = marks.filter((mark) => mark.studentId !== next.studentId);
  return next.status === null ? others : [...others, next as Mark];
}

/** Everyone who still has no mark, in roster order. */
export function unmarked<Student extends { _id: string }>(students: Student[], marks: RosterMark[]): Student[] {
  const done = new Set(marks.map((mark) => mark.studentId));
  return students.filter((student) => !done.has(student._id));
}
