// Saved and recent Route Finder routes, kept in this browser's localStorage as
// a convenience. Storage can throw (private mode, blocked site data), so every
// read and write degrades to "no saved routes" rather than breaking the page.

import { parseRouteList, type RouteEntry } from "~/apps/shared/route-finder/saved-routes";

export function readRouteList(key: string): RouteEntry[] {
  try {
    return parseRouteList(window.localStorage.getItem(key));
  } catch {
    return [];
  }
}

export function writeRouteList(key: string, value: RouteEntry[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable; the in-memory list still works for this visit.
  }
}
