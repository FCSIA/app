import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@/lib/convex-react";
import { api } from "~/apps/convex/src/_generated/api";
import { mutedChannels } from "~/apps/shared/channel-notifications";

/** Channels muted right now, mapped to when the mute ends (`null` = until turned back on). */
export function useMutedChannels() {
  const preferences = useQuery(api.notifications.preferences.list);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Lapsed timed mutes drop out on the next minute.
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return useMemo(() => mutedChannels(preferences ?? [], now), [now, preferences]);
}
