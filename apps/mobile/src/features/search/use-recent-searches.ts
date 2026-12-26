import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@/lib/storage-keys";
import { parseRecentSearches, withRecentSearch } from "./recent-searches";

/** Searches that led somewhere, kept on this phone until sign-out. */
export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEYS.recentSearches)
      .then((stored) => {
        if (active) setRecent(parseRecentSearches(stored));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function remember(search: string) {
    const next = withRecentSearch(recent, search);
    setRecent(next);
    void AsyncStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(next)).catch(() => {});
  }

  function clear() {
    setRecent([]);
    void AsyncStorage.removeItem(STORAGE_KEYS.recentSearches).catch(() => {});
  }

  return { recent, remember, clear };
}
