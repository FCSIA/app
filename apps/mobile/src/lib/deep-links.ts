import type { Href } from "expo-router";
import { resolveAppHref } from "./deep-link-route";
import { openPage } from "./open-page";

export function openAppHref(href?: string | null) {
  // The destination is chosen at runtime from a notification or link, so the typed-route check cannot see it.
  openPage(resolveAppHref(href) as Href);
}
