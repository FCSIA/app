'use client';

import { useQuery } from '@/lib/convex-react';
import { api } from '~/apps/convex/src/_generated/api';

export function useAdminModerationPending(enabled = true) {
  return useQuery(api.moderation.reports.pendingCount, enabled ? {} : 'skip') ?? 0;
}

export function pendingReportCountLabel(count: number) {
  return count > 100 ? '100+' : String(count);
}
