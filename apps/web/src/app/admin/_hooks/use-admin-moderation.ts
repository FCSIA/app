'use client';

import { useDeferredValue, useState } from 'react';
import { useMutation, useStreamPaginatedQuery, useQuery } from '@/lib/convex-react';
import { api } from '~/apps/convex/src/_generated/api';
import type { Id } from '~/apps/convex/src/_generated/dataModel';
import { useToast } from '@/hooks/use-toast';
import { useReportStatusMutation } from './use-report-status-mutation';

const PAGE_SIZE = 20;

export function useAdminModeration() {
  const { toast } = useToast();

  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [moderationSearch, setModerationSearch] = useState('');
  const deferredModerationSearch = useDeferredValue(moderationSearch.trim());

  const keywordResult = useQuery(api.moderation.keywords.list, {});
  const keywords = keywordResult ?? [];
  const reports = useStreamPaginatedQuery(api.moderation.reports.listPage, {
    search: deferredModerationSearch || undefined,
  }, { initialNumItems: PAGE_SIZE });

  const addKeyword = useMutation(api.moderation.keywords.add);
  const removeKeyword = useMutation(api.moderation.keywords.remove);
  const reportMutation = useReportStatusMutation('Report');

  const addKeywordMutation = {
    mutate: (kw: string) => {
      if (adding) return;
      setAdding(true);
      void addKeyword({ keyword: kw })
        .then(() => {
          setKeyword('');
          toast({ title: 'Keyword added' });
        })
        .catch((error: unknown) =>
          toast({
            title:
              error instanceof Error ? error.message : 'Failed to add keyword',
            variant: 'destructive',
          }),
        )
        .finally(() => setAdding(false));
    },
    isPending: adding,
  };

  const removeKeywordMutation = {
    mutate: (ruleId: string) => {
      if (removing) return;
      setRemoving(true);
      void removeKeyword({ ruleId: ruleId as Id<'moderationKeywordRules'> })
        .then(() => toast({ title: 'Removed' }))
        .catch((error: unknown) =>
          toast({
            title:
              error instanceof Error
                ? error.message
                : 'Failed to remove keyword',
            variant: 'destructive',
          }),
        )
        .finally(() => setRemoving(false));
    },
    isPending: removing,
  };

  return {
    isLoading: reports.status === 'LoadingFirstPage',
    queueStatus: reports.status,
    loadMore: () => reports.loadMore(PAGE_SIZE),
    isKeywordsLoading: keywordResult === undefined,
    keyword,
    setKeyword,
    keywords,
    addKeywordMutation,
    removeKeywordMutation,
    moderationSearch,
    setModerationSearch,
    deferredModerationSearch,
    filteredReports: reports.results,
    reportMutation,
  };
}
