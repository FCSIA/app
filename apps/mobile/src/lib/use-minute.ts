import { useEffect, useState } from "react";
import { useAppActive } from "@/lib/use-app-active";

/** The current time, refreshed as each step of the clock turns and whenever the app comes back to the front. */
function useTick(stepMs: number) {
  const active = useAppActive();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = new Date();
      setNow(current);
      timer = setTimeout(tick, stepMs - (current.getTime() % stepMs) + 20);
    };
    tick();
    return () => clearTimeout(timer);
  }, [active, stepMs]);
  return now;
}

export const useMinute = () => useTick(60_000);

/** For live countdowns only: whatever uses this redraws every second. */
export const useSecond = () => useTick(1_000);
