'use client';

import {
  CHANNEL_MESSAGE_CATEGORY as MESSAGE_CATEGORY,
  CHANNEL_NOTIFICATION_MODES as NOTIFICATION_MODES,
  MUTE_DURATIONS,
  channelModeLevels,
  channelNotificationMode,
  mutedChannels,
  type ChannelNotificationMode as NotificationMode,
  type ChannelPreference as NotificationPreference,
} from '~/apps/shared/channel-notifications';
import { channelMuteScopeKey } from '~/apps/shared/notifications';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@/lib/convex-react';
import { ArrowLeft, Bell, BellOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { Tooltip } from '@/components/ui/tooltip';
import { api } from '~/apps/convex/src/_generated/api';
import { isMuteActive } from '~/apps/shared/notification-mute';
import { useToast } from '@/hooks/use-toast';

type ChannelNotificationSettingsProps = {
  clubId: string;
  channelId: string;
  channelName: string;
};

/** Channels the viewer has muted right now, mapped to when the mute ends
 *  (`null` = until turned back on). Lapsed timed mutes drop out on the next
 *  minute tick. One subscription, shared by every caller. */
export function useMutedChannels(): ReadonlyMap<string, number | null> {
  const preferences = useQuery(api.notifications.preferences.list);
  const now = useMinuteClock();
  return useMemo(() => mutedChannels(preferences ?? [], now), [now, preferences]);
}

function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const EMPTY_NOTIFICATION_PREFERENCES: NotificationPreference[] = [];

export function ChannelNotificationSettings({
  clubId,
  channelId,
  channelName,
}: ChannelNotificationSettingsProps) {
  const { toast } = useToast();
  const upsertPreference = useMutation(api.notifications.preferences.upsert);
  const resetChannel = useMutation(api.notifications.preferences.resetChannel);
  const setChannelMute = useMutation(api.notifications.preferences.setChannelMute);
  const preferences =
    useQuery(api.notifications.preferences.list) ?? EMPTY_NOTIFICATION_PREFERENCES;
  const modeRequestVersion = useRef(0);
  const muteRequestVersion = useRef(0);
  const [optimisticMode, setOptimisticMode] = useState<NotificationMode | null>(null);
  const [optimisticMuted, setOptimisticMuted] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'settings' | 'mute'>('settings');

  const storedMode = channelNotificationMode(preferences, channelId);
  const mode = optimisticMode ?? storedMode;
  const mutePreference = preferences.find(
    (preference) =>
      preference.category === MESSAGE_CATEGORY &&
      preference.scopeKey === channelMuteScopeKey(channelId),
  );
  const storedMuted = isMuteActive(mutePreference, Date.now());
  const muted = optimisticMuted ?? storedMuted;

  useEffect(() => {
    if (optimisticMode !== null && optimisticMode === storedMode) {
      setOptimisticMode(null);
    }
  }, [optimisticMode, storedMode]);

  useEffect(() => {
    if (optimisticMuted !== null && optimisticMuted === storedMuted) {
      setOptimisticMuted(null);
    }
  }, [optimisticMuted, storedMuted]);

  const setMode = async (nextMode: NotificationMode) => {
    const requestVersion = modeRequestVersion.current + 1;
    modeRequestVersion.current = requestVersion;
    setOptimisticMode(nextMode);
    try {
      if (nextMode === 'default') {
        await resetChannel({ channelId });
      } else {
        await Promise.all(
          channelModeLevels(nextMode).map((level) =>
            upsertPreference({ ...level, clubId, channelId }),
          ),
        );
      }
    } catch (error) {
      if (modeRequestVersion.current !== requestVersion) return;
      setOptimisticMode(null);
      toast({
        title: error instanceof Error ? error.message : 'Could not update channel alerts',
        variant: 'destructive',
      });
    }
  };

  const setMuted = async (nextMuted: boolean, duration: number | null = null) => {
    const requestVersion = muteRequestVersion.current + 1;
    muteRequestVersion.current = requestVersion;
    setOptimisticMuted(nextMuted);
    try {
      await setChannelMute({
        clubId,
        channelId,
        muted: nextMuted,
        mutedUntil: nextMuted && duration !== null ? Date.now() + duration : null,
      });
    } catch (error) {
      if (muteRequestVersion.current !== requestVersion) return;
      setOptimisticMuted(null);
      toast({
        title: error instanceof Error ? error.message : 'Could not update channel mute',
        variant: 'destructive',
      });
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setView('settings');
      }}
    >
      <Tooltip content="Channel notification settings">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Channel notification settings">
            {muted ? <BellOff /> : <Bell />}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent
        inset="compact"
        align="start"
        collisionPadding={8}
        className="w-72 max-w-[calc(100vw-1rem)]"
      >
        {view === 'mute' ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1 px-1 pb-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Back to notification settings"
                onClick={() => setView('settings')}
              >
                <ArrowLeft />
              </Button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">Mute #{channelName}</p>
              </div>
            </div>
            {MUTE_DURATIONS.map((option) => (
              <Button
                key={option.label}
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  void setMuted(true, option.duration);
                  setOpen(false);
                }}
              >
                {option.label}
              </Button>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="px-2 pt-1">
              <p className="truncate text-sm font-semibold">#{channelName}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              leadingIcon={muted ? Bell : BellOff}
              onClick={() => {
                if (muted) {
                  void setMuted(false);
                  setOpen(false);
                } else {
                  setView('mute');
                }
              }}
            >
              {muted ? 'Unmute channel' : 'Mute channel'}
            </Button>
            <Separator />
            <RadioGroup
              value={mode}
              onValueChange={(value) => {
                void setMode(value as NotificationMode);
                setOpen(false);
              }}
              className="w-full"
            >
              {NOTIFICATION_MODES.map((option, index) => (
                <RadioItem
                  key={option.value}
                  index={index}
                  value={option.value}
                  label={option.label}
                />
              ))}
            </RadioGroup>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
