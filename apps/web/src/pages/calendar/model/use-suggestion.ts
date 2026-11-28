import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { callAll, queryKeyOf } from "~/shared/api/index.ts";
import { planItemsList } from "~/shared/api/index.ts";
import { applyPending, somedayEntries, WAITING_INPUT } from "~/entities/plan-item/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { monthOf, todayOf, weekStartOf } from "~/shared/lib/dates.ts";
import { useShownWrites } from "~/shared/outbox/index.ts";
import { usePrefs } from "~/shared/prefs/index.ts";

/** Five plans on the card; the rest are counted. */
export const CARD_LIMIT = 5;

/** The card is decided once when the app opens: later visits to the calendar in the same run do not bring it back. */
let decided = false;

export interface Waiting {
  readonly id: string;
  readonly title: string;
}

/**
 * The plans waiting in 언젠가, oldest first, and whether the card shows: on the first open of a new week (Sunday
 * start) or a new month, when something waits. Only the periods that were shown are written, on this device.
 */
export const useSuggestion = (): {
  readonly visible: boolean;
  readonly waiting: ReadonlyArray<Waiting>;
  readonly hide: () => void;
} => {
  const viewer = useViewer();
  const read = useQuery({
    queryKey: queryKeyOf(planItemsList, WAITING_INPUT),
    queryFn: ({ signal }) => callAll(planItemsList, WAITING_INPUT, signal),
  });
  const pending = useShownWrites(viewer.data?.id, read.dataUpdatedAt);
  const shown = usePrefs((prefs) => prefs.suggestShown);
  const markShown = usePrefs((prefs) => prefs.markSuggestShown);
  const [visible, setVisible] = useState(false);

  const waiting = useMemo(() => {
    if (read.data === undefined) return [];
    const today = todayOf();
    const base = { items: read.data.items, occurrences: [], series: [] };
    return somedayEntries(applyPending(base, pending, { today, from: today, to: today }));
  }, [read.data, pending]);

  useEffect(() => {
    if (decided || read.data === undefined) return;
    decided = true;
    const today = todayOf();
    const periods = [`w:${weekStartOf(today)}`, `m:${monthOf(today)}`];
    if (waiting.length === 0 || periods.every((period) => shown.includes(period))) return;
    periods.forEach(markShown);
    setVisible(true);
  }, [read.data, waiting, shown, markShown]);

  return { visible: visible && waiting.length > 0, waiting, hide: () => setVisible(false) };
};
