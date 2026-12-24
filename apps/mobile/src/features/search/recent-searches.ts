export const MAX_RECENT_SEARCHES = 5;

/** The searches saved on this phone; anything unreadable counts as none. */
export function parseRecentSearches(stored: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string").slice(0, MAX_RECENT_SEARCHES) : [];
  } catch {
    return [];
  }
}

/** Puts a search first, without repeating it in another case. */
export function withRecentSearch(list: readonly string[], search: string) {
  const text = search.trim();
  if (text.length < 2) return [...list];
  return [text, ...list.filter((item) => item.toLowerCase() !== text.toLowerCase())].slice(0, MAX_RECENT_SEARCHES);
}
