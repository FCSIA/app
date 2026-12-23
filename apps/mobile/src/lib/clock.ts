import { useMemo } from "react";
import { useCurrentUser } from "@/lib/auth";
import { clockFormat } from "@/lib/format";

/** Times written the way this person chose in Settings: 1:45 PM or 13:45. */
export function useClock() {
  const use24HourTime = useCurrentUser()?.use24HourTime ?? false;
  return useMemo(() => clockFormat(use24HourTime), [use24HourTime]);
}
