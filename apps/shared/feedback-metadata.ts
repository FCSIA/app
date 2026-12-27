export const FEEDBACK_DISPLAY_MODES = ["browser", "standalone"] as const;
export const FEEDBACK_COLOR_SCHEMES = ["light", "dark"] as const;

const ROUTE_SEGMENT_STATIC_RE = /^[a-zA-Z0-9._-]+$/;
const ROUTE_SEGMENT_DYNAMIC_RE = /^\[(?:\.\.\.)?[a-zA-Z0-9_]+\]$|^\[\[\.\.\.[a-zA-Z0-9_]+\]\]$/;

/** Accepts only parameterized route templates (e.g. `/clubs/[clubId]`), never raw IDs or URLs. */
export function isSafeFeedbackRoutePattern(value: string): boolean {
  if (!value || value.length > 200 || !value.startsWith("/") || /[\r\n\x00-\x1f\s?#\\]/.test(value)) {
    return false;
  }
  if (value === "/") return true;
  const segments = value.slice(1).split("/");
  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      ((ROUTE_SEGMENT_STATIC_RE.test(segment) && !segment.includes("..")) ||
        ROUTE_SEGMENT_DYNAMIC_RE.test(segment)),
  );
}

/** Diagnostics only: no identity, IP, referrer, query string, or free-form URL. */
export type FeedbackMetadata = {
  userAgent: string;
  platform: string;
  language: string;
  timezone: string;
  viewportWidth: number;
  viewportHeight: number;
  screenWidth: number;
  screenHeight: number;
  pixelRatio: number;
  touchPoints: number;
  displayMode: (typeof FEEDBACK_DISPLAY_MODES)[number];
  previousRoute?: string;
  theme?: string;
  colorScheme?: (typeof FEEDBACK_COLOR_SCHEMES)[number];
  reducedMotion?: boolean;
  online?: boolean;
};
