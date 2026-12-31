/**
 * What the photos picked for a day have come to in this window, day by day: how many are made small, how many went up of
 * the ones that go together, and which have just gone up. It is kept here and not on a screen, so every screen of the
 * day says the same and none loses it by being left. It is for what the person sees and decides nothing: the rows of the
 * device say where a photo is (`photo-status.ts`).
 */
import { Duration } from "effect";
import type { LocalDate } from "../lib/dates.ts";
import { afterDelay } from "../runtime/index.ts";

const SENT_DURATION = Duration.seconds(3);
const SLOW_DURATION = Duration.seconds(10);

/** How long a photo is said to have just gone up. */
export const SENT_MS = Duration.toMillis(SENT_DURATION);
/** How long after a pick its making small is said to take a while. */
export const SLOW_MS = Duration.toMillis(SLOW_DURATION);

export interface DayWork {
  /** The photos being read and made small now. */
  readonly making: ReadonlySet<string>;
  /** The photos of the last pick of this window, and of the picks before it that were not all made small as it began. */
  readonly picked: ReadonlySet<string>;
  /** Of all the photos made small since none was, what a closed app left too: how many are done, and how many there are. */
  readonly done: number;
  readonly total: number;
  /** The first of them was picked more than `SLOW_MS` ago. */
  readonly slow: boolean;
  /** The photos that go together, from the pick (or the press that sends them again) until each went up or did not. */
  readonly going: ReadonlySet<string>;
  /** Of those that go together, the ones that were put on the line: the count that stands until all are over. */
  readonly line: ReadonlySet<string>;
  /** Of those, the ones the server took. */
  readonly sent: ReadonlySet<string>;
  /** All of them were over less than `SENT_MS` ago. */
  readonly justOver: boolean;
  /** The photos the server took less than `SENT_MS` ago, each with its order on the day. */
  readonly taken: ReadonlyMap<string, number>;
  /** How many of them did not get on with the large view over the app bar, and whether that was told. */
  readonly missed: number;
  readonly told: boolean;
}

const NONE: ReadonlySet<string> = new Set();
const NO_WORK: DayWork = {
  making: NONE,
  picked: NONE,
  done: 0,
  total: 0,
  slow: false,
  going: NONE,
  line: NONE,
  sent: NONE,
  justOver: false,
  taken: new Map(),
  missed: 0,
  told: false,
};

const works = new Map<LocalDate, DayWork>();
/* the photos the person took off or chose another for, in this window or another */
const off = new Set<string>();
const timers = new Map<string, () => void>();
const listeners = new Set<() => void>();
const missListeners = new Set<(count: number) => void>();
/* how many large views stand over the app bar */
let viewers = 0;

export const workOf = (day: LocalDate): DayWork | undefined => works.get(day);

/** The person took `id` off: told apart from one the device has no more because it went up. One put back is on the device again. */
export const wasTakenOff = (id: string): boolean => off.has(id);

export const onWork = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** `tell` is given how many photos of one batch did not get on while the large view was open: once for a batch. */
export const onPhotosMissed = (tell: (count: number) => void): (() => void) => {
  missListeners.add(tell);
  return () => missListeners.delete(tell);
};

const after = (name: string, duration: Duration.Input, then: () => void): void => {
  timers.get(name)?.();
  const cancel = afterDelay(duration, () => {
    if (timers.get(name) === cancel) timers.delete(name);
    then();
  });
  timers.set(name, cancel);
};

const stop = (name: string): void => {
  timers.get(name)?.();
  timers.delete(name);
};

const isIdle = (work: DayWork): boolean =>
  work.making.size === 0 && work.going.size === 0 && !work.justOver && work.taken.size === 0;

const change = (day: LocalDate, next: (work: DayWork) => DayWork): void => {
  const before = works.get(day);
  const work = next(before ?? NO_WORK);
  if (work === before) return;
  if (isIdle(work)) works.delete(day);
  else works.set(day, work);
  for (const listener of listeners) listener();
};

const plus = (ids: ReadonlySet<string>, ...more: ReadonlyArray<string>): ReadonlySet<string> =>
  new Set([...ids, ...more]);
const less = (ids: ReadonlySet<string>, id: string): ReadonlySet<string> => {
  if (!ids.has(id)) return ids;
  const rest = new Set(ids);
  rest.delete(id);
  return rest;
};

/** `ids` go together with what is still going, or begin anew. */
const joined = (work: DayWork, ids: ReadonlyArray<string>): DayWork =>
  work.going.size > 0
    ? { ...work, going: plus(work.going, ...ids) }
    : {
        ...work,
        going: new Set(ids),
        line: NONE,
        sent: NONE,
        justOver: false,
        missed: 0,
        told: false,
      };

const tellMissed = (day: LocalDate): void => {
  const work = works.get(day);
  if (work === undefined || work.missed === 0 || work.told || viewers === 0) return;
  change(day, (now) => ({ ...now, told: true }));
  for (const tell of missListeners) tell(work.missed);
};

/** One of the photos that go together is over: `next` is the work without it. */
const over = (day: LocalDate, next: (work: DayWork) => DayWork): void => {
  const wasGoing = (works.get(day)?.going.size ?? 0) > 0;
  let ended = false;
  let missed = 0;
  change(day, (now) => {
    const work = next(now);
    ended = work.going.size === 0 && (wasGoing || work.sent !== now.sent);
    missed = work.told ? 0 : work.missed;
    return ended ? { ...work, justOver: work.sent.size > 0, told: true } : work;
  });
  if (!ended) return;
  if (missed > 0 && viewers > 0) for (const tell of missListeners) tell(missed);
  after(`over ${day}`, SENT_DURATION, () => change(day, (work) => ({ ...work, justOver: false })));
};

const dayGoing = (id: string): LocalDate | undefined => {
  for (const [day, work] of works) if (work.going.has(id)) return day;
  return undefined;
};

/**
 * Photos of `day` begin to be read and made small. Call it in the picking event. `picked`: they were picked, or asked for
 * again, in this window; otherwise a closed app left them.
 */
export const beginMaking = (day: LocalDate, ids: ReadonlyArray<string>, picked: boolean): void => {
  if (ids.length === 0) return;
  if ((works.get(day)?.making.size ?? 0) === 0)
    after(`slow ${day}`, SLOW_DURATION, () =>
      change(day, (work) => (work.making.size === 0 ? work : { ...work, slow: true })),
    );
  change(day, (now) => {
    const work =
      now.making.size > 0 ? now : { ...now, picked: NONE, done: 0, total: 0, slow: false };
    // a pick begins anew once the ones before it are made, though what a closed app left may be under way still
    const going = [...work.picked].some((id) => work.making.has(id)) ? work.picked : NONE;
    return joined(
      {
        ...work,
        making: plus(work.making, ...ids),
        picked: picked ? plus(going, ...ids) : work.picked,
        total: work.total + ids.filter((id) => !work.making.has(id)).length,
      },
      ids,
    );
  });
};

/**
 * A photo is no longer being made small: it is on the `line`, it `failed`, or it is `gone` (another window made it, the
 * person took it off, nothing came of it). One that is not being made is left alone.
 */
export const endMaking = (day: LocalDate, id: string, how: "line" | "failed" | "gone"): void => {
  if (works.get(day)?.making.has(id) !== true) return;
  const made = (work: DayWork): DayWork => ({
    ...work,
    making: less(work.making, id),
    done: work.done + 1,
  });
  if (how === "line") change(day, (work) => ({ ...made(work), line: plus(work.line, id) }));
  else
    over(day, (work) => ({
      ...made(work),
      going: less(work.going, id),
      missed: work.missed + (how === "failed" && viewers > 0 ? 1 : 0),
    }));
  if (works.get(day)?.making.size === 0) stop(`slow ${day}`);
};

/** Photos of `day` that wait to be sent, not failed: the ones not counted yet go together from now on. */
export const goTogether = (day: LocalDate, ids: ReadonlyArray<string>): void => {
  const work = works.get(day) ?? NO_WORK;
  const more = ids.filter((id) => !(work.going.has(id) && work.line.has(id)));
  if (more.length === 0) return;
  change(day, (now) => {
    const next = joined(now, more);
    return { ...next, line: plus(next.line, ...more) };
  });
};

/** The server has the photo on its day. */
export const wentUp = (day: LocalDate, id: string, order: number): void => {
  over(day, (now) => {
    // one that failed before and went up on its own, when those it went with were long over
    const work = now.going.size > 0 || now.justOver ? now : joined(now, []);
    return {
      ...work,
      going: less(work.going, id),
      line: plus(work.line, id),
      sent: plus(work.sent, id),
      taken: new Map([...work.taken, [id, order]]),
    };
  });
  after(`taken ${id}`, SENT_DURATION, () =>
    change(day, (work) => {
      const taken = new Map(work.taken);
      return taken.delete(id) ? { ...work, taken } : work;
    }),
  );
};

/** The photo did not go up: it is no longer waited for by those it goes with. */
export const failedOnWay = (id: string): void => {
  const day = dayGoing(id);
  if (day === undefined) return;
  over(day, (work) => ({
    ...work,
    going: less(work.going, id),
    missed: work.missed + (viewers > 0 ? 1 : 0),
  }));
};

/** The person took the photo off, or another stands in its place: it is counted no more. */
export const takenOffWay = (id: string): void => {
  off.add(id);
  for (const [on, work] of works) {
    // one that did not get on is counted with those it went with until they are over
    const missed = work.line.has(id) && !work.going.has(id) && !work.sent.has(id);
    // one that had just gone up is not on the day to say so any more
    if (missed || work.taken.has(id))
      change(on, (now) => ({
        ...now,
        line: missed ? less(now.line, id) : now.line,
        taken: new Map([...now.taken].filter(([each]) => each !== id)),
      }));
  }
  const day = dayGoing(id);
  if (day === undefined) return;
  endMaking(day, id, "gone");
  if (works.get(day)?.going.has(id) === true)
    over(day, (work) => ({ ...work, going: less(work.going, id), line: less(work.line, id) }));
};

/** What another window did with the photos counted here: the ones that `isGone` says the device has no more are counted no more. */
export const dropGone = (isGone: (id: string) => boolean): void => {
  const counted = [...works.values()].flatMap((work) =>
    [...new Set([...work.going, ...work.line])].filter(
      (id) => !work.making.has(id) && !work.sent.has(id),
    ),
  );
  for (const id of counted) if (isGone(id)) takenOffWay(id);
};

/** The line has stopped, with some that go together perhaps behind what stopped it: what did not get on is told now. */
export const lineRested = (): void => {
  for (const [day, work] of works) if (work.making.size === 0) tellMissed(day);
};

/**
 * The large view is open over the app bar: a photo that does not get on meanwhile is told by a toast. Returns the way
 * to say it has closed.
 */
export const photoViewerOpened = (): (() => void) => {
  viewers += 1;
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    viewers -= 1;
    if (viewers > 0) return;
    // the app bar is seen again and says them
    for (const [day, work] of works)
      if (work.missed > 0) change(day, (now) => ({ ...now, missed: 0 }));
  };
};

/** Another person's, or nobody's: nothing of what the photos came to is left. */
export const forgetWork = (): void => {
  for (const name of timers.keys()) stop(name);
  off.clear();
  if (works.size === 0) return;
  works.clear();
  for (const listener of listeners) listener();
};
