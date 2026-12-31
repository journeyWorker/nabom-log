import { useCallback, useSyncExternalStore } from "react";
import { minutesNow } from "~/shared/lib/day/index.ts";

/** The time now, as minutes since the midnight that begins the person's day, drawn again every half minute while `active` (the line of now is only on today). */
export function useMinutesNow(active: boolean): number {
  const clock = useCallback(
    (tick: () => void): (() => void) => {
      if (!active) return () => undefined;
      const timer = window.setInterval(tick, 30_000);
      return () => window.clearInterval(timer);
    },
    [active],
  );
  return useSyncExternalStore(clock, () => minutesNow());
}
