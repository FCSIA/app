/** Take up to four menu destinations the staff viewer actually has access to. */
export function staffShortcutItems<Item extends { path: string }>(items: readonly Item[]) {
  const priority = ["/admin/school-day", "/admin/feedback", "/announcements", "/admin", "/flex-friday", "/route-finder"];
  return priority.flatMap((path) => {
    const item = items.find((candidate) => candidate.path === path);
    return item ? [item] : [];
  }).slice(0, 4);
}
