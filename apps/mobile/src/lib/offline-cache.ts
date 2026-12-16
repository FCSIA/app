import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { useEffect, useState } from "react";
import { schoolDateKey, schoolDayBounds } from "~/apps/shared/school-time";
import { useConvexConnectionState } from "./convex-react";
import { useLiveCurrentUser } from "./auth";
import { STORAGE_KEYS } from "./storage-keys";

const prefix = STORAGE_KEYS.offlineCachePrefix;
const version = prefix + "v2:";
const maxAge = 24 * 60 * 60 * 1000;
type Snapshot<T> = { key: string; day: string; savedAt: number; value: T };

// Serialize writes and cleanup so an outstanding write can't recreate a
// snapshot after sign-out. A failed best-effort write mustn't block the next.
let writes = Promise.resolve();
function enqueue(operation: () => Promise<void>) {
  writes = writes.then(operation).catch(() => {});
  return writes;
}

export function clearOfflineCache(legacyOnly = false) {
  return enqueue(async () => {
    const keys = await AsyncStorage.getAllKeys();
    const retired = keys.filter((key) => key === STORAGE_KEYS.user ||
      (key.startsWith(prefix) && (!legacyOnly || !key.startsWith(version))));
    if (retired.length) await AsyncStorage.multiRemove(retired);
  });
}

export function useOfflineValue<T>(name: string, live: T | undefined | null) {
  const viewer = useLiveCurrentUser();
  const key = viewer ? version + viewer._id + ":" + name : null;
  const [saved, setSaved] = useState<Snapshot<T>>();
  const [networkDown, setOffline] = useState(false);
  const { isWebSocketConnected } = useConvexConnectionState();
  const isOffline = networkDown || !isWebSocketConnected;
  const [, tick] = useState(0);
  const now = Date.now();
  const day = schoolDateKey(now);
  const expires = Math.min(schoolDayBounds(day).end, (saved?.savedAt ?? now) + maxAge);

  useEffect(() => NetInfo.addEventListener((state) => {
    setOffline(state.isConnected === false || state.isInternetReachable === false);
  }), []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSaved(undefined);
      tick((n) => n + 1);
    }, Math.max(1, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [expires]);

  useEffect(() => {
    setSaved(undefined);
    if (!key) return;
    if (live === null) {
      void enqueue(() => AsyncStorage.removeItem(key));
      return;
    }
    if (!isOffline && live !== undefined) {
      const snapshot = { key, day, savedAt: Date.now(), value: live };
      void enqueue(() => AsyncStorage.setItem(key, JSON.stringify(snapshot)));
      return;
    }
    if (!isOffline) return;

    let current = true;
    void writes.then(async () => {
      const raw = await AsyncStorage.getItem(key);
      if (!raw || !current) return;
      const snapshot = JSON.parse(raw) as Snapshot<T>;
      const age = Date.now() - snapshot.savedAt;
      if (snapshot.key === key && snapshot.day === day && Number.isFinite(snapshot.savedAt)
          && age >= 0 && age < maxAge && snapshot.value != null) setSaved(snapshot);
    }).catch(() => {});
    return () => { current = false; };
  }, [key, day, live, isOffline]);

  // A signed-out or unresolved identity never inherits an on-disk identity.
  // A live null is authoritative even during a connection transition.
  const cached = saved?.key === key && saved.day === day && now < expires ? saved.value : undefined;
  const value = !key ? undefined : live === null ? null : isOffline ? cached : live;
  return { value, isOffline, isStale: isOffline && value != null };
}
