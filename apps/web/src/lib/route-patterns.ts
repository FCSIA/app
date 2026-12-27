import { isSafeFeedbackRoutePattern } from '~/apps/shared/feedback-metadata';

type CompiledPattern = {
  pattern: string;
  segments: string[];
  specificity: number;
};

const DYNAMIC_SINGLE_RE = /^\[[^.[\]]+\]$/;
const CATCH_ALL_RE = /^\[\.\.\.[^.[\]]+\]$/;
const OPTIONAL_CATCH_ALL_RE = /^\[\[\.\.\.[^.[\]]+\]\]$/;
const ROUTE_GROUP_RE = /^\([^)]+\)$/;

const FEEDBACK_ROUTES = new Set(['/report']);

function compilePattern(pattern: string): CompiledPattern | null {
  if (!isSafeFeedbackRoutePattern(pattern)) return null;
  const rawSegments = pattern === '/' ? [] : pattern.slice(1).split('/');
  const segments = rawSegments.filter((segment) => !ROUTE_GROUP_RE.test(segment));
  let specificity = 0;
  for (const segment of segments) {
    if (OPTIONAL_CATCH_ALL_RE.test(segment)) specificity += 1;
    else if (CATCH_ALL_RE.test(segment)) specificity += 2;
    else if (DYNAMIC_SINGLE_RE.test(segment)) specificity += 4;
    else specificity += 8;
  }
  return {
    pattern: segments.length === 0 ? '/' : `/${segments.join('/')}`,
    segments,
    specificity,
  };
}

function matchesSegments(patternSegments: string[], pathSegments: string[]): boolean {
  for (let i = 0; i < patternSegments.length; i += 1) {
    const patternSegment = patternSegments[i]!;
    if (OPTIONAL_CATCH_ALL_RE.test(patternSegment)) {
      return i === patternSegments.length - 1;
    }
    if (CATCH_ALL_RE.test(patternSegment)) {
      return i === patternSegments.length - 1 && pathSegments.length > i;
    }
    if (i >= pathSegments.length) return false;
    if (DYNAMIC_SINGLE_RE.test(patternSegment)) {
      if (!pathSegments[i]) return false;
      continue;
    }
    if (patternSegment !== pathSegments[i]) return false;
  }
  return pathSegments.length === patternSegments.length;
}

/**
 * Maps a live pathname to its parameterized App Router template (e.g.
 * `/clubs/abc123/settings` -> `/clubs/[clubId]/settings`). Fails closed and
 * returns `undefined` if no known route template matches, so runtime IDs,
 * slugs, tokens, and query strings are never emitted.
 */
export function matchRoutePattern(
  pathname: string,
  patterns: readonly string[],
): string | undefined {
  const withoutQuery = pathname.split('?')[0]?.split('#')[0] ?? '';
  if (!withoutQuery.startsWith('/')) return undefined;
  const normalized = withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, '') : '/';
  const pathSegments = normalized === '/' ? [] : normalized.slice(1).split('/');
  if (pathSegments.some((segment) => segment.length === 0)) return undefined;

  let best: CompiledPattern | null = null;
  for (const rawPattern of patterns) {
    const compiled = compilePattern(rawPattern);
    if (!compiled || !matchesSegments(compiled.segments, pathSegments)) continue;
    if (
      !best ||
      compiled.specificity > best.specificity ||
      (compiled.specificity === best.specificity && compiled.segments.length > best.segments.length)
    ) {
      best = compiled;
    }
  }
  return best?.pattern;
}

function configuredRoutePatterns(): string[] {
  const raw = process.env.NEXT_PUBLIC_APP_ROUTE_PATTERNS;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === 'string')
      : [];
  } catch {
    return [];
  }
}

let lastFeedbackRoute: string | undefined;

export function recordFeedbackRoute(
  pathname: string,
  patterns: readonly string[] = configuredRoutePatterns(),
): string | undefined {
  const matched = matchRoutePattern(pathname, patterns);
  if (!matched || FEEDBACK_ROUTES.has(matched)) return undefined;
  lastFeedbackRoute = matched;
  return matched;
}

export function getLastFeedbackRoute(): string | undefined {
  return lastFeedbackRoute;
}

export function resetLastFeedbackRouteForTest() {
  lastFeedbackRoute = undefined;
}
