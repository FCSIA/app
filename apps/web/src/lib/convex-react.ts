'use client';

import { useEffect, useState } from 'react';
import {
  usePaginatedQuery as useConvexPaginatedQuery,
  type PaginatedQueryReference,
  type PaginatedQueryArgs,
  type UsePaginatedQueryReturnType,
} from 'convex/react';
import { usePaginatedQuery as useHelpersPaginatedQuery } from 'convex-helpers/react';
import { getFunctionName } from 'convex/server';

export * from '~/apps/shared/convex-react';

type PaginatedOptions = { initialNumItems: number; keepPreviousResults?: boolean; scopeKey?: string };

/** Preserve a settled list during a filter refresh, explicitly opted in by
 * the feature. A changed query/scope or skip never exposes another list. */
function useSettledPages<Query extends PaginatedQueryReference>(
  query: Query,
  args: PaginatedQueryArgs<Query> | 'skip',
  options: PaginatedOptions,
  current: UsePaginatedQueryReturnType<Query>,
): UsePaginatedQueryReturnType<Query> & { isStale: boolean } {
  const scope = `${getFunctionName(query)}|${options.scopeKey ?? ''}`;
  const [settled, setSettled] = useState<{ scope: string; results: typeof current.results } | null>(null);
  const skipped = args === 'skip';
  const retainPrevious = !!options.keepPreviousResults;
  useEffect(() => {
    if (skipped || !retainPrevious) setSettled(null);
    else if (current.status !== 'LoadingFirstPage') setSettled({ scope, results: current.results });
  }, [skipped, retainPrevious, current.results, current.status, scope]);
  const isStale = !!options.keepPreviousResults && args !== 'skip' && current.status === 'LoadingFirstPage' && settled?.scope === scope;
  return { ...current, results: isStale ? settled.results : current.results, isStale };
}

export function usePaginatedQuery<Query extends PaginatedQueryReference>(
  query: Query,
  args: PaginatedQueryArgs<Query> | 'skip',
  options: PaginatedOptions,
): UsePaginatedQueryReturnType<Query> & { isStale: boolean } {
  return useSettledPages(query, args, options, useConvexPaginatedQuery(query, args, options));
}

/** For queries paginated with convex-helpers streams, whose bounded scans can
 * return split or empty pages that the native hook does not reassemble. */
export function useStreamPaginatedQuery<Query extends PaginatedQueryReference>(
  query: Query,
  args: PaginatedQueryArgs<Query> | 'skip',
  options: PaginatedOptions,
): UsePaginatedQueryReturnType<Query> & { isStale: boolean } {
  return useSettledPages(query, args, options, useHelpersPaginatedQuery(query, args, options));
}
