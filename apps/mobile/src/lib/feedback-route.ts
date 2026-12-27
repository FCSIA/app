import { isSafeFeedbackRoutePattern } from "~/apps/shared/feedback-metadata";

const ROUTE_GROUP_RE = /^\([^)]+\)$/;
const FEEDBACK_ROUTES = new Set(["/feedback"]);

let lastMobileFeedbackRoute: string | undefined;

/**
 * Formats Expo Router `useSegments()` (which keeps dynamic params like
 * `[clubId]` literal rather than runtime values) into a privacy-safe route
 * template that stays current automatically as routes change.
 */
export function formatMobileRoutePattern(segments: readonly string[]): string | undefined {
  const clean = segments.filter((segment) => segment.length > 0 && !ROUTE_GROUP_RE.test(segment));
  const candidate = clean.length === 0 ? "/" : `/${clean.join("/")}`;
  return isSafeFeedbackRoutePattern(candidate) ? candidate : undefined;
}

export function recordMobileFeedbackRoute(segments: readonly string[]): string | undefined {
  const pattern = formatMobileRoutePattern(segments);
  if (!pattern || FEEDBACK_ROUTES.has(pattern)) return undefined;
  lastMobileFeedbackRoute = pattern;
  return pattern;
}

export function getLastMobileFeedbackRoute(): string | undefined {
  return lastMobileFeedbackRoute;
}
