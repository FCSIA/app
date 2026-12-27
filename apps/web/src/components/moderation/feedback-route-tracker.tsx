'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { recordFeedbackRoute } from '@/lib/route-patterns';

/** Tracks the last matched parameterized route template in memory for feedback diagnostics. */
export function FeedbackRouteTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) recordFeedbackRoute(pathname);
  }, [pathname]);

  return null;
}
