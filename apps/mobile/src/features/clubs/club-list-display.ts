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
