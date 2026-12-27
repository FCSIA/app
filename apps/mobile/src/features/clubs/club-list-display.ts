/** Keep an opening grade number or acronym intact, then skip connectors for initials. */
export function clubListInitials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const first = words[0] ?? "";
  const grade = first.match(/^\d{1,2}/)?.[0];
  if (grade) return grade;
  if (/^[A-Z]{2}$/.test(first)) return first;
  const second = words.slice(1).find((word) => !/^(and|at|for|of|the|club)$/i.test(word));
  const firstLetters = Array.from(first);
  return (second
    ? (firstLetters[0] ?? "") + Array.from(second)[0]
    : firstLetters.slice(0, 2).join("")
  ).toUpperCase() || "C";
}

const clubNameOrder = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function compareClubNames(left: { name: string }, right: { name: string }): number {
  return clubNameOrder.compare(left.name, right.name);
}

export function clubMemberLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

export function clubCapacityLabel(count: number, limit?: number | null): string | null {
  if (limit == null || limit <= 0) return null;
  if (count >= limit) return "Full";
  return count / limit >= 0.9 ? "Nearly full" : null;
}
