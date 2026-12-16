'use client';

import { useRef, useState } from 'react';
import { useMutation } from '@/lib/convex-react';
import { useToast } from '@/hooks/use-toast';
import { api } from '~/apps/convex/src/_generated/api';
import type { Doc, Id } from '~/apps/convex/src/_generated/dataModel';

type ReportStatus = Doc<'moderationReports'>['status'];

export function useReportStatusMutation(label: 'Feedback' | 'Report') {
  const { toast } = useToast();
  const updateReport = useMutation(api.moderation.reports.update);
  const pending = useRef(false);
  const [isPending, setIsPending] = useState(false);

  function mutate({ id, status, expectedStatus, reviewNote }: {
    id: Id<'moderationReports'>;
    status: ReportStatus;
    expectedStatus: ReportStatus;
    reviewNote: string;
  }) {
    if (pending.current) return;
    pending.current = true;
    setIsPending(true);
    void updateReport({ reportId: id, status, expectedStatus, reviewNote })
      .then(() => toast({ title: `${label} updated` }))
      .catch((error: unknown) => toast({
        title: error instanceof Error ? error.message : `${label} update failed`,
        variant: 'destructive',
      }))
      .finally(() => {
        pending.current = false;
        setIsPending(false);
      });
  }

  return { mutate, isPending };
}
