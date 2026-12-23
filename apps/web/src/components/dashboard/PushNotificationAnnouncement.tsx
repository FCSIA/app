'use client';

import { readStorage, writeStorage } from '@/lib/browser-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BellOff } from 'lucide-react';
import { Banner, BannerTitle, BannerActions, BannerAction } from '@/components/ui/banner';
import { useEnablePush, usePushReenablePrompt } from '@/components/notifications/enable-push';
import { useToast } from '@/hooks/use-toast';
import { useQuery } from '@/lib/convex-react';
import { isPushOptedOut, permissionState, pushAvailability } from '@/lib/push-notifications';
import { devicePlatform } from '@/lib/pwa';
import { api } from '~/apps/convex/src/_generated/api';
import { getPushAnnouncement, type PushAnnouncementDevice } from './push-announcement';

const DISMISSED_AT_KEY = 'ia.push-reenable-announcement.dismissed-at.v1';
// Push can be lost again later, so a dismissal is not forever.
const DISMISSAL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Offers first-time desktop setup and the existing lost-push recovery flow.
 * Browser state is read after hydration and refreshed when settings change.
 */
export function PushNotificationAnnouncement() {
  const prompt = usePushReenablePrompt();
  const [device, setDevice] = useState<PushAnnouncementDevice | null>(null);
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const dismissedForSession = useRef(false);
  const announcement = getPushAnnouncement(device, prompt);
  const publicKey = useQuery(
    api.notifications.push.getPublicKey,
    announcement ? {} : 'skip',
  );
  const configuredKey = publicKey ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;
  const enablePush = useEnablePush();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const refreshDevice = useCallback(() => {
    setDevice({
      platform: devicePlatform(),
      availability: pushAvailability(),
      permission: permissionState(),
      optedOut: isPushOptedOut(),
    });
    const dismissedAt = Number(readStorage(DISMISSED_AT_KEY));
    setDismissed(
      dismissedForSession.current ||
      (dismissedAt > 0 && Date.now() - dismissedAt < DISMISSAL_MS),
    );
  }, []);

  useEffect(() => {
    let active = true;
    let permissionStatus: PermissionStatus | undefined;
    refreshDevice();
    window.addEventListener('focus', refreshDevice);
    window.addEventListener('storage', refreshDevice);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshDevice();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Not every supported push browser exposes notification permissions here.
    // Focus/visibility and the action's finally handler cover those browsers.
    if (navigator.permissions?.query) {
      void navigator.permissions.query({ name: 'notifications' }).then((status) => {
        if (!active) return;
        permissionStatus = status;
        status.addEventListener('change', refreshDevice);
      }).catch(() => {});
    }

    return () => {
      active = false;
      window.removeEventListener('focus', refreshDevice);
      window.removeEventListener('storage', refreshDevice);
      document.removeEventListener('visibilitychange', onVisibility);
      permissionStatus?.removeEventListener('change', refreshDevice);
    };
  }, [refreshDevice]);

  const open = Boolean(announcement && dismissed === false && configuredKey);
  const blocked = announcement === 'blocked';
  const title = blocked
    ? 'Notifications are blocked in your browser'
    : announcement === 'enable'
      ? 'Get desktop notifications'
      : 'Notifications are off';
  const enableLabel = announcement === 'enable'
    ? 'Enable desktop notifications'
    : 'Turn notifications back on';

  const enable = () => {
    if (!configuredKey) return;
    setBusy(true);
    // Called first, inside the tap, so iOS still shows the permission prompt.
    enablePush(configuredKey)
      .then(({ permission }) => {
        if (permission === 'denied') {
          toast({
            title: 'Notifications are blocked. Turn them on for this app in your device settings.',
            variant: 'destructive',
          });
        }
      })
      .catch((error: unknown) => {
        toast({
          title: error instanceof Error ? error.message : 'Could not turn on notifications',
          variant: 'destructive',
        });
      })
      .finally(() => {
        refreshDevice();
        setBusy(false);
      });
  };

  const dismiss = () => {
    dismissedForSession.current = true;
    setDismissed(true);
    writeStorage(DISMISSED_AT_KEY, String(Date.now()));
  };

  return (
    <Banner
      variant="fixed"
      size="compact"
      icon={BellOff}
      open={open}
      dismissible
      dismissLabel="Dismiss notifications announcement"
      onDismiss={dismiss}
      aria-busy={busy}
    >
      <BannerTitle className="truncate">{title}</BannerTitle>
      {!blocked ? (
        <BannerActions className="@max-sm/banner:!col-start-3 @max-sm/banner:!row-start-1 @max-sm/banner:!-my-1 @max-sm/banner:!ml-2">
          <BannerAction variant="primary" loading={busy} onClick={enable} aria-label={enableLabel}>
            Turn on
          </BannerAction>
        </BannerActions>
      ) : null}
    </Banner>
  );
}
