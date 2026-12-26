'use client';

import { GLOBAL_SCOPE_KEY, preferenceScopeKey } from '~/apps/shared/notifications';

import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { useMutation, useQuery } from '@/lib/convex-react';
import { Switch } from '@/components/ui/switch';
import { api } from '~/apps/convex/src/_generated/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import type { NotificationCategory } from '~/apps/convex/src/validators';

type NotificationScopeSwitchProps = {
  category: NotificationCategory;
  label: string;
  clubId?: string;
  channelId?: string;
  announcementId?: string;
  eventId?: string;
  scopeKey?: string;
  defaultEnabled?: boolean;
  locked?: boolean;
  compact?: boolean;
  className?: string;
  parentEnabled?: boolean;
  onOptimisticChange?: (enabled: boolean | null) => void;
};

export function NotificationScopeSwitch({
  category,
  label,
  clubId,
  channelId,
  announcementId,
  eventId,
  scopeKey,
  defaultEnabled = true,
  locked: lockedProp = false,
  compact = false,
  className,
  parentEnabled = true,
  onOptimisticChange,
}: NotificationScopeSwitchProps) {
  const { toast } = useToast();
  const upsertPreference = useMutation(api.notifications.preferences.upsert);
  const [pending, setPending] = useState(false);
  const [optimisticEnabled, setOptimisticEnabled] = useState<boolean | null>(null);
  const resolvedScopeKey =
    scopeKey ?? preferenceScopeKey({ channelId, announcementId, eventId, clubId });

  const preferences = useQuery(api.notifications.preferences.list);

  const preference = preferences?.find(
    (pref) => pref.category === category && pref.scopeKey === resolvedScopeKey,
  ) ?? preferences?.find(
    (pref) => pref.category === category && pref.scopeKey === GLOBAL_SCOPE_KEY,
  );
  const locked = lockedProp || preference?.locked === true;
  const storedEnabled = locked
    || (preferences === undefined ? defaultEnabled : preference ? preference.enabled !== false : defaultEnabled);
  const enabled = parentEnabled && (optimisticEnabled ?? storedEnabled);
  const disabled = locked || !parentEnabled || pending || preferences === undefined;

  useEffect(() => {
    if (optimisticEnabled !== null && preferences !== undefined && storedEnabled === optimisticEnabled) {
      setOptimisticEnabled(null);
      onOptimisticChange?.(null);
    }
  }, [onOptimisticChange, optimisticEnabled, preferences, storedEnabled]);

  const togglePreference = async (nextEnabled: boolean) => {
    if (disabled) return;
    setPending(true);
    setOptimisticEnabled(nextEnabled);
    onOptimisticChange?.(nextEnabled);
    try {
      await upsertPreference({
        category,
        enabled: nextEnabled,
        clubId,
        channelId,
        announcementId,
        eventId,
        scopeKey: resolvedScopeKey,
      });
    } catch {
      setOptimisticEnabled(null);
      onOptimisticChange?.(null);
      toast({ title: 'Could not save notification preference', variant: 'destructive' });
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className={cn(
        'flex min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/25',
        compact && 'px-0 py-0 hover:bg-transparent',
        locked && 'opacity-80',
        className,
      )}
      title={
        locked
          ? 'This notification is required'
          : !parentEnabled
            ? 'Turn on club notifications to change this channel'
          : preferences === undefined
            ? 'Loading'
            : pending
              ? 'Saving'
              : undefined
      }
    >
      {locked ? <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="Required notification" /> : null}
      <Switch
        label={label}
        controlOnly={compact}
        shape="rounded"
        aria-label={`${label}: ${enabled ? 'on' : 'off'}`}
        size={compact ? "compact" : undefined}
        checked={enabled}
        onToggle={() => void togglePreference(!enabled)}
        disabled={disabled}
        className={compact ? undefined : "min-w-0 flex-1"}
      />
    </div>
  );
}
