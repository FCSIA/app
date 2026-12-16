'use client';

import { useDeferredValue, useState } from 'react';
import { useMutation, useStreamPaginatedQuery } from '@/lib/convex-react';
import { api } from '~/apps/convex/src/_generated/api';
import type { Id } from '~/apps/convex/src/_generated/dataModel';
import type { FeedbackStatus } from '~/apps/shared/feedback-status';
import { useToast } from '@/hooks/use-toast';
import { useReportStatusMutation } from './use-report-status-mutation';

const PAGE_SIZE = 20;

export function useAdminFeedback(status: FeedbackStatus) {
  const { toast } = useToast();
  const [feedbackSearch, setFeedbackSearch] = useState('');
  const deferredFeedbackSearch = useDeferredValue(feedbackSearch.trim());
  const reports = useStreamPaginatedQuery(api.moderation.reports.listFeedbackPage, {
    status,
    search: deferredFeedbackSearch || undefined,
  }, { initialNumItems: PAGE_SIZE });
  const reportMutation = useReportStatusMutation('Feedback');
  const addFeedbackResponse = useMutation(api.moderation.reports.addFeedbackResponse);
  const retryGithubIssueSync = useMutation(api.moderation.reports.retryGithubIssueSync);

  async function responseMutation({ reportId, body }: { reportId: Id<'moderationReports'>; body: string }) {
    try {
      await addFeedbackResponse({ reportId, body });
      toast({ title: 'Response sent' });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : 'Failed to send response',
        variant: 'destructive',
      });
      throw error;
    }
  }

  async function retryGithubIssueMutation(reportId: Id<'moderationReports'>) {
    try {
      await retryGithubIssueSync({ reportId });
      toast({ title: 'GitHub issue retry queued' });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : 'Unable to retry GitHub issue sync',
        variant: 'destructive',
      });
      throw error;
    }
  }

  return {
    isLoading: reports.status === 'LoadingFirstPage',
    queueStatus: reports.status,
    loadMore: () => reports.loadMore(PAGE_SIZE),
    feedbackSearch,
    setFeedbackSearch,
    deferredFeedbackSearch,
    reports: reports.results,
    reportMutation,
    responseMutation,
    retryGithubIssueMutation,
  };
}
