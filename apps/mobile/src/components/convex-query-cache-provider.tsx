'use client';

import type { ReactNode } from 'react';
import { api } from '~/apps/convex/src/_generated/api';
import {
  QueryKeepAliveContext,
  useConvexAuth,
  useTransientQuery,
  useViewerQueryCache,
} from '@/lib/convex-react';

export function ConvexQueryCacheProvider({
  children, idleMs, maxIdleQueries,
}: {
  children: ReactNode;
  idleMs?: number;
  maxIdleQueries?: number;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const viewer = useTransientQuery(api.users.me.me, isAuthenticated && !isLoading ? {} : 'skip');
  const cache = useViewerQueryCache(viewer?._id, idleMs, maxIdleQueries);
  return (
    <QueryKeepAliveContext.Provider value={cache}>{children}</QueryKeepAliveContext.Provider>
  );
}
