/**
 * The rows of one table of the device's store that belong to one person, kept in memory for as long as any screen asks
 * for them. The store answers a moment after a screen opens, and a screen that draws what it has in that moment draws
 * a write that is waiting as if it were not (a row that comes in a frame after the page, a band that pushes the page
 * down once the store has answered). Here the last answer is there when the screen is drawn the first time: one
 * subscription to the store stays while any screen listens (the shell's band always does), and the first one can be
 * asked for before the screens are (`warm`). A window that is behind another reads nothing (`visibility.ts`): the
 * subscription ends as it goes behind, and begins again, with a read, as it comes to the front.
 */
import { liveQuery, type Subscription } from "dexie";
import { Effect } from "effect";
import { useCallback, useSyncExternalStore } from "react";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { isHidden, onVisibility } from "./visibility.ts";

interface Place<Row> {
  rows: ReadonlyArray<Row>;
  readonly listeners: Set<() => void>;
  subscription?: Subscription | undefined;
}

export interface Watched<Row> {
  readonly rowsOf: (owner: string | undefined) => ReadonlyArray<Row>;
  /** The store has said the rows of `owner` (none is an answer too): what `rowsOf` gives is what it holds. */
  readonly answered: (owner: string) => boolean;
  readonly watch: (owner: string, listener: () => void) => () => void;
  /** What this tab did to the table is told at once, not when the store has been asked again: the screens that listen draw it in the same moment. */
  readonly change: (
    owner: string,
    update: (rows: ReadonlyArray<Row>) => ReadonlyArray<Row>,
  ) => void;
  /** Reads the rows now, so the first screen is drawn with them. A store that does not answer leaves it to the screens. */
  readonly warm: (owner: string) => Promise<void>;
  /** Everything kept is let go and every subscription to the store ends: the store the rows came from is gone (a sign-out, the server's 403). The screens that listen draw no rows. */
  readonly forget: () => void;
}

export const watchedRows = <Row>(read: (owner: string) => Promise<Row[]>): Watched<Row> => {
  const none: ReadonlyArray<Row> = [];
  const places = new Map<string, Place<Row>>();
  /* how many times everything was let go: a read that began before one does not land after it */
  let forgotten = 0;
  /* the way to stop hearing of this window going behind another or coming to the front, while any screen listens */
  let stopHearingWindow: (() => void) | undefined;

  const placeOf = (owner: string): Place<Row> => {
    const held = places.get(owner);
    if (held !== undefined) return held;
    const made: Place<Row> = { rows: none, listeners: new Set() };
    places.set(owner, made);
    return made;
  };

  /* reads the rows, and again each time the store says they changed, until the subscription ends */
  const follow = (owner: string, place: Place<Row>): void => {
    place.subscription ??= liveQuery(() => read(owner)).subscribe({
      next: (rows) => {
        place.rows = rows;
        for (const each of place.listeners) each();
      },
      // failure-policy: a store that does not answer leaves the screens with the rows they last had; the list of records asks the store itself and says so
      error: () => undefined,
    });
  };

  /* ends the subscription: nothing a read begun on it still has to say is heard */
  const unfollow = (place: Place<Row>): void => {
    place.subscription?.unsubscribe();
    place.subscription = undefined;
  };

  /* the window went behind another (it reads nothing and keeps the rows it has) or came to the front (it reads, and draws what it finds) */
  const behindOrInFront = (): void => {
    for (const [owner, place] of places) {
      if (isHidden()) {
        unfollow(place);
      } else follow(owner, place);
    }
  };

  const stopHearing = (): void => {
    stopHearingWindow?.();
    stopHearingWindow = undefined;
  };

  return {
    rowsOf: (owner) => (owner === undefined ? none : (places.get(owner)?.rows ?? none)),
    answered: (owner) => (places.get(owner)?.rows ?? none) !== none,
    change: (owner, update) => {
      const place = places.get(owner);
      if (place === undefined) return;
      place.rows = update(place.rows);
      // a read begun before this change may still answer without it, and would take it back: it is let go and the store is
      // asked again, so what the store says from then on is what is drawn
      if (place.subscription !== undefined) {
        unfollow(place);
        follow(owner, place);
      }
      for (const each of place.listeners) each();
    },
    watch: (owner, listener) => {
      const place = placeOf(owner);
      place.listeners.add(listener);
      stopHearingWindow ??= onVisibility(behindOrInFront);
      if (!isHidden()) follow(owner, place);
      return () => {
        place.listeners.delete(listener);
        if (place.listeners.size > 0) return;
        place.subscription?.unsubscribe();
        // nobody listens any more: what was kept is no longer known to be true
        if (places.get(owner) === place) places.delete(owner);
        if (places.size === 0) stopHearing();
      };
    },
    warm: (owner) =>
      runBrowser(
        Effect.gen(function* () {
          if (places.has(owner)) return;
          const before = forgotten;
          const rows = yield* tryPromise(() => read(owner));
          // rows read before the store was let go are not put back after it
          if (before === forgotten && !places.has(owner)) placeOf(owner).rows = rows;
        }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
      ),
    forget: () => {
      forgotten += 1;
      for (const place of places.values()) {
        unfollow(place);
        place.rows = none;
        const listening = [...place.listeners];
        place.listeners.clear();
        for (const each of listening) each();
      }
      places.clear();
      stopHearing();
    },
  };
};

/** The rows of `owner`, drawn from what is kept and drawn again when the store says they changed. */
export const useWatchedRows = <Row>(
  store: Watched<Row>,
  owner: string | undefined,
): ReadonlyArray<Row> => {
  const subscribe = useCallback(
    (listener: () => void) =>
      owner === undefined ? () => undefined : store.watch(owner, listener),
    [store, owner],
  );
  return useSyncExternalStore(
    subscribe,
    () => store.rowsOf(owner),
    () => store.rowsOf(undefined),
  );
};
