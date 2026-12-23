/**
 * Which reads a write touches. A write the server applied makes only the reads that can show it out of date: a sticker
 * leaves the plans, the days, the photos, the weather and the holidays as they were, so the app asks for none of those
 * again (`arch-08`). The reads are named by the first part of their query key (the operation's name).
 *
 * - A read that is open now is read again once a write it lacks has been applied.
 * - A read nobody has open (the page a form left for, a month the calendar scrolled past) is marked out of date and read
 *   when it is opened again, not now.
 * - A write is drawn over the reads it touches until each of them was read after the server applied it.
 */
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import {
  daysGet,
  daysList,
  emotionsList,
  feedbackReportsList,
  heardHead,
  insightsList,
  invitesList,
  listOrdersList,
  onHeadHeard,
  photosList,
  planItemsList,
  planSeriesExpand,
  restPeriodsList,
  routinesList,
  stickersList,
} from "~/shared/api/index.ts";
import { appliedRows, readHead, readOrder, type AppliedRow } from "~/shared/outbox/index.ts";

/** The reads a write is drawn over (the ones `useShownWrites` is given the keys of). */
const OVERLAID_READS: ReadonlySet<string> = new Set([
  daysGet.name,
  daysList.name,
  photosList.name,
  emotionsList.name,
  planItemsList.name,
  planSeriesExpand.name,
  listOrdersList.name,
  routinesList.name,
  restPeriodsList.name,
  stickersList.name,
]);

/** A read of the kinds a write is drawn over: one of them nobody has open is still old when its page opens again. */
export const isOverlaidRead = (query: Query): boolean =>
  OVERLAID_READS.has(String(query.queryKey[0]));

const PLANS = [planItemsList.name, planSeriesExpand.name, insightsList.name];
const ROUTINES = [routinesList.name, stickersList.name, restPeriodsList.name, insightsList.name];

/** The reads by the collection a write is on (`plan-items.complete` is on `plan-items`). */
const READS_BY_COLLECTION: Readonly<Record<string, ReadonlyArray<string>>> = {
  "plan-items": PLANS,
  "plan-series": PLANS,
  occurrences: PLANS,
  routines: ROUTINES,
  stickers: ROUTINES,
  "rest-periods": ROUTINES,
  days: [daysList.name, daysGet.name, insightsList.name],
  emotions: [emotionsList.name, daysList.name, insightsList.name],
  photos: [photosList.name, daysList.name, insightsList.name],
  "feedback-reports": [feedbackReportsList.name],
  invites: [invitesList.name],
  "list-orders": [listOrdersList.name],
};

/** Whether the write `operation` can change what `query` shows (a read of the cache, or one the device keeps). A write of a collection nobody listed here touches every read (the safe side). */
export const touches = (operation: string, query: { readonly queryKey: QueryKey }): boolean => {
  const reads = READS_BY_COLLECTION[operation.split(".")[0] ?? ""];
  return reads === undefined || reads.includes(String(query.queryKey[0]));
};

/** The day a write of a day is on; none for a write of anything else. */
const dayWritten = ({ operation, input }: AppliedRow): unknown =>
  operation.startsWith("days.") && typeof input === "object" && input !== null && "id" in input
    ? input.id
    : undefined;

/** Whether the applied `row` can change what `query` shows: a day's own read shows the writes of that day and no other's. */
const changes = (row: AppliedRow, query: Query): boolean => {
  if (!touches(row.operation, query)) return false;
  const day = dayWritten(row);
  return day === undefined || query.queryKey[0] !== daysGet.name || query.queryKey[1] === day;
};

/** The reads the person's writes change: what the journal holds, so a head they are behind says they may be out of date. */
const WRITTEN_READS: ReadonlySet<string> = new Set(Object.values(READS_BY_COLLECTION).flat());

/**
 * The reads brought back from the device's copy (none of them asked by this page) are as new as the journal was when
 * each was made (`readHead`). Once the page hears that the journal is further on (an answer of the person's says so;
 * who is signed in is asked at every open and when the connection comes back), those of the reads the writes change
 * that are behind it are out of date: the ones open now are read again, the others when they open. One that is not
 * behind is as the server has it and is not asked again (arch-024-03). The rest (the holidays, the profile) are not the
 * journal's and keep their own time (`staleTime`). A read this page made is not asked again here: what this page wrote
 * is `readLacking`'s. A read on its way is not called back: it lands with the head of its own answer. Returns how to stop.
 */
export const askBehindJournal = (client: QueryClient): (() => void) => {
  const behind = (head: number): void =>
    void client.invalidateQueries(
      {
        predicate: (query) =>
          query.state.data !== undefined &&
          readOrder(query) === 0 &&
          WRITTEN_READS.has(String(query.queryKey[0])) &&
          readHead(query) < head,
      },
      { cancelRefetch: false },
    );
  behind(heardHead());
  return onHeadHeard(behind);
};

/** Whether a read was asked before a write the server applied that touches it: it does not show what the server has. */
export const lacks = (query: Query, row: AppliedRow): boolean =>
  query.state.data !== undefined && readOrder(query) < row.appliedIn && changes(row, query);

/** Whether a read lacks any of the writes the app still draws. */
export const lacksAWrite = (query: Query): boolean =>
  appliedRows().some((row) => lacks(query, row));

/**
 * Whether every read `row` touches (one open now, or one of the overlaid kinds a page left for) was asked after the server
 * applied it: nothing needs to draw it over a read any more. A read that was cancelled, that failed, or that nobody has
 * opened since is older than the write, and the write is drawn over it until it is not. A read the write does not touch
 * does not hold it.
 */
export const reflected =
  (client: QueryClient) =>
  (row: AppliedRow): boolean =>
    client
      .getQueryCache()
      .findAll()
      .every(
        (query) =>
          !changes(row, query) ||
          query.state.data === undefined ||
          readOrder(query) > row.appliedIn ||
          (!query.isActive() && !isOverlaidRead(query)),
      );

/** Whether a read a screen draws on now lacks a write the server applied: it is read again when it can be. */
export const behind = (client: QueryClient): boolean =>
  appliedRows().some((row) =>
    client
      .getQueryCache()
      .findAll({ type: "active" })
      .some((query) => lacks(query, row)),
  );

/** The reads that a write about to be kept makes out of date: what is being read of them now is dropped. */
export const cancelTouched = (client: QueryClient, operation: string): Promise<void> =>
  client.cancelQueries({ predicate: (query) => touches(operation, query) });

/**
 * After the server applied writes: the reads that lack one are marked out of date, and the ones open now are read again.
 * The same for the reads a write the server refused touches (`refused`, its operation): the screen drew it, and goes back
 * to what the server has.
 */
export const readLacking = (
  client: QueryClient,
  refused: ReadonlyArray<string> = [],
): Promise<void> =>
  client.invalidateQueries({
    predicate: (query) =>
      lacksAWrite(query) || refused.some((operation) => touches(operation, query)),
    refetchType: "active",
  });
