import { THEME_NAMES } from '~/packages/design-tokens/src/color';
import type { FeedbackMetadata } from '~/apps/shared/feedback-metadata';
import { getLastFeedbackRoute } from '@/lib/route-patterns';

function activeThemeName(): string | undefined {
  const classes = document.documentElement.classList;
  return THEME_NAMES.find((name) => classes.contains(name));
}

export function collectFeedbackMetadata(): FeedbackMetadata {
  const previousRoute = getLastFeedbackRoute();
  const theme = activeThemeName();
  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    userAgent: navigator.userAgent.slice(0, 512),
    platform: navigator.platform.slice(0, 512),
    language: navigator.language.slice(0, 512),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    screenWidth: screen.width,
    screenHeight: screen.height,
    pixelRatio: window.devicePixelRatio || 1,
    touchPoints: navigator.maxTouchPoints,
    displayMode: window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser',
    ...(previousRoute ? { previousRoute } : {}),
    ...(theme ? { theme } : {}),
    colorScheme,
    reducedMotion,
    online: navigator.onLine,
  };
}
