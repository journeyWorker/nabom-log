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

/**
 * The card is decided once when the app opens: later visits to the calendar in the same run do not bring it back. It is
 * decided only for a calendar that was opened with the plans already read: a read that comes in later never puts the line in
 * (or takes it out of) a calendar the person is already looking at (D40), so it waits for the next visit.
 */
let decided = false;

export interface Waiting {
  readonly id: string;
  readonly title: string;
}

const periodsNow = (): ReadonlyArray<string> => {
  const today = todayOf();
  return [`w:${weekStartOf(today)}`, `m:${monthOf(today)}`];
};

const waitingOf = (
  data: { readonly items: Parameters<typeof applyPending>[0]["items"] },
  pending: Parameters<typeof applyPending>[1],
): ReadonlyArray<Waiting> => {
  const today = todayOf();
  const base = { items: data.items, occurrences: [], series: [] };
  return somedayEntries(applyPending(base, pending, { today, from: today, to: today }));
};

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
  const queryKey = queryKeyOf(planItemsList, WAITING_INPUT);
  const read = useQuery({
    queryKey,
    queryFn: ({ signal }) => callAll(planItemsList, WAITING_INPUT, signal),
  });
  const pending = useShownWrites(viewer.data?.id, [queryKey]);
  const shown = usePrefs((prefs) => prefs.suggestShown);
  const markShown = usePrefs((prefs) => prefs.markSuggestShown);
  /* decided in the first render, so the line is there with the calendar and is not slid in after it */
  const [readAtOpen] = useState(read.data !== undefined);
  const [visible, setVisible] = useState(
    () =>
      !decided &&
      read.data !== undefined &&
      waitingOf(read.data, pending).length > 0 &&
      !periodsNow().every((period) => shown.includes(period)),
  );

  const waiting = useMemo(
    () => (read.data === undefined ? [] : waitingOf(read.data, pending)),
    [read.data, pending],
  );

  useEffect(() => {
    if (decided || !readAtOpen) return;
    decided = true;
    if (visible) periodsNow().forEach(markShown);
  }, [readAtOpen, visible, markShown]);

  return { visible: visible && waiting.length > 0, waiting, hide: () => setVisible(false) };
};
