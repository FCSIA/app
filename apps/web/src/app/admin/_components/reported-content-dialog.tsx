'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { FunctionReturnType } from 'convex/server';
import { api } from '~/apps/convex/src/_generated/api';
import type { Id } from '~/apps/convex/src/_generated/dataModel';
import { REPORTED_CONTENT_LABELS } from '~/apps/shared/labels';
import { displayName } from '~/apps/shared/user-name';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useMutation, useQuery } from '@/lib/convex-react';
import { formatDateTime } from '../_lib/admin-utils';

type Report = FunctionReturnType<typeof api.moderation.reports.listPage>['page'][number];

/** The reported item next to the reason, so staff can judge it without hunting for it. */
export function ReportedContentDialog({ report, onClose }: { report: Report | null; onClose: () => void }) {
  return (
    <Dialog open={report !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      {report ? <Content key={report._id} report={report} /> : null}
    </Dialog>
  );
}

function Content({ report }: { report: Report }) {
  const { toast } = useToast();
  const content = useQuery(api.moderation.reports.getReportedContent, { reportId: report._id });
  const deleteMessage = useMutation(api.clubs.channels.deleteMessage);
  const [step, setStep] = useState<'idle' | 'confirm' | 'deleting'>('idle');
  const kind = (REPORTED_CONTENT_LABELS[report.contentType] ?? 'Content').toLowerCase();

  async function remove(messageId: Id<'clubChannelMessages'>) {
    setStep('deleting');
    try {
      await deleteMessage({ messageId });
      toast({ title: 'Message deleted' });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : 'Message not deleted',
        variant: 'destructive',
      });
    } finally {
      setStep('idle');
    }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Reported {kind}</DialogTitle>
        <DialogDescription>
          {displayName(report.submitter)} reported this {formatDateTime(report.createdAt)}
        </DialogDescription>
      </DialogHeader>
      <p className="whitespace-pre-wrap break-words text-sm text-foreground">{report.reason}</p>
      {content === undefined ? (
        <Skeleton className="mt-3 h-24 w-full" />
      ) : content === null ? null : (
        <div className="mt-3 space-y-3 rounded-lg bg-muted p-4 text-sm">
          {report.reportedUser || content.place ? (
            <div>
              {report.reportedUser ? <p className="font-semibold">{displayName(report.reportedUser)}</p> : null}
              {content.place ? <p className="text-muted-foreground">{content.place}</p> : null}
            </div>
          ) : null}
          {content.isDeleted ? (
            <p className="text-muted-foreground">This {kind} was deleted.</p>
          ) : content.text ? (
            <p className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words">{content.text}</p>
          ) : null}
          {content.attachmentNames.map((name, index) => (
            <p key={`${index}-${name}`} className="truncate text-muted-foreground">
              Attached: {name}
            </p>
          ))}
          {!content.isDeleted && (content.href || content.deletableMessageId) ? (
            <div className="flex flex-wrap gap-2">
              {content.href ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={content.href}>{content.deletableMessageId ? 'Open in chat' : `Open ${kind}`}</Link>
                </Button>
              ) : null}
              {content.deletableMessageId ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  loading={step === 'deleting'}
                  onClick={() =>
                    step === 'confirm' ? void remove(content.deletableMessageId!) : setStep('confirm')
                  }
                >
                  {step === 'confirm' ? 'Delete for everyone?' : 'Delete message'}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </DialogContent>
  );
}
