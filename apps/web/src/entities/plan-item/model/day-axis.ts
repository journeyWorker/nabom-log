/**
 * The time axis of a day (docs/design/service-v3/02-flows-and-wireframes.md 2.2 and 3): where a plan with a time stands on
 * the 24 hours, how plans that overlap share the width, and where a press on a free place puts a new block. Minutes
 * are minutes since midnight; the screen turns them into pixels with `HOUR_PX`.
 */
import { Duration } from "effect";
import type { MouseEvent } from "react";
import { m } from "~/shared/i18n/index.ts";
import { hoursAndMinutes, makeTime, type ClockTime } from "~/shared/lib/clock.ts";
import { dayStartMinutes } from "~/shared/lib/day/index.ts";
import type { Entry } from "./entry.ts";

/** An hour is 56px (`--spacing-hour`), so a quarter of an hour is 14px. */
export const HOUR_PX = 56;
export const DAY_SPAN = Duration.days(1);
/** A press on a free place begins its block at the half hour before it. */
export const SNAP_STEP = Duration.minutes(30);
/** A block of a new plan is an hour long. */
export const NEW_SPAN = Duration.hours(1);
/** No block is shorter than a quarter of an hour. */
export const MIN_SPAN = Duration.minutes(15);
/** A block is at least 44px tall to be pressed: how many minutes that is. Blocks that would touch it are drawn side by side. */
export const TARGET_MINUTES = Math.ceil((44 / HOUR_PX) * 60);
/** More than this many plans at one time and the rest is `+N`. */
export const SIDE_BY_SIDE = 2;
/** The minute of the calendar day the axis begins at: the hour the person's day begins at. */
export const axisStart = (): number => dayStartMinutes();
/** Where the axis ends: the next day begins, a whole day after it began. */
export const axisEnd = (): number => axisStart() + Duration.toMinutes(DAY_SPAN);
/** The hours of the axis from its first, 24 of them: the ones past 23 are the next morning's. */
export const axisHours = (): ReadonlyArray<number> =>
  Array.from({ length: 24 }, (_, at) => axisStart() / 60 + at);
/**
 * The last time a plan that begins at `start` can end at: five minutes before midnight, the last step of the wheel, when
 * it begins before midnight; a plan does not pass midnight (a time is a time of one calendar day). Begun after midnight
 * it can go as far as the axis does.
 */
export const lastEndFor = (start: number): number => {
  const day = Duration.toMinutes(DAY_SPAN);
  return start < day ? day - 5 : axisEnd();
};

/** The room above the first hour's line, where its label is half over the line. */
export const AXIS_TOP_ROOM = 12;
/** How far under the top of the scroll the hour the day opens on is put: its label is drawn above its line (10px), and is whole. */
export const LABEL_LEAD = 18;
/** The height of the line that stands over the axis once the band has gone by (`passed-line.tsx`). */
export const PASSED_LINE_PX = 48;

/** A block is 44px tall at least, to be pressed; the 4px between two blocks that stand side by side or one over the other is the tile seam. */
const MIN_PX = 44;
export const SEAM = 4;

/** Where a block stands in the column of the axis: from its start to its end (44px at least), in its column of `cols`. */
export const blockBox = (start: number, end: number, col: number, cols: number) => {
  const height = Math.max(toPx(end) - toPx(start), MIN_PX);
  return {
    top: toPx(start) + SEAM / 2,
    height: height - SEAM,
    left: `calc(${(col / cols) * 100}% + ${col === 0 ? 0 : SEAM / 2}px)`,
    width: `calc(${100 / cols}% - ${cols === 1 ? 0 : SEAM / 2}px)`,
  };
};

/** `오후 2시`: the name of an hour of the axis (an hour past 23 is the next morning's: 24 is 오전 12시). */
export const hourName = (hour: number): string =>
  m.day_hour({
    meridiem: (hour % 24 >= 12 ? m.time_pm : m.time_am)(),
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/**
 * The minute a press at `clientY` is at inside the hour button, to the nearest half hour: 0, 30, or 60 (the next hour's line).
 * The label of an hour stands over its line, half above it, so what is pressed at the label is the line it names; a press that has no place, a key, is the hour.
 */
export const minuteOfPress = (event: MouseEvent<HTMLElement>): number => {
  const box = event.currentTarget.getBoundingClientRect();
  if (event.detail === 0 || box.height === 0) return 0;
  return Math.max(0, Math.round(((event.clientY - box.top) / box.height) * 2) * 30);
};

/** Whether a span lies over some block of the day (a free place is one it does not). */
export const overlapsBlock = (
  blocks: ReadonlyArray<{ readonly start: number; readonly end: number }>,
  span: { readonly start: number; readonly end: number },
): boolean => blocks.some((block) => block.start < span.end && span.start < block.end);

/** Where a minute of the axis stands, from the top of the axis (its first hour's line). */
export const toPx = (minutes: number): number => ((minutes - axisStart()) / 60) * HOUR_PX;
/** How tall a stretch of minutes is. */
export const lengthPx = (minutes: number): number => (minutes / 60) * HOUR_PX;
/** A time of day as the minutes since its calendar midnight (`07:30` is 450): a clock reading, not a place on the axis. */
export const toMinutes = (time: ClockTime): number => {
  const { h, m } = hoursAndMinutes(time);
  return h * 60 + m;
};
/** A place on the axis as a time of day: the minutes below midnight are the next morning's (1530 is 01:30). */
export const toTime = (minutes: number): ClockTime => {
  const day = Duration.toMinutes(DAY_SPAN);
  const at = ((minutes % day) + day) % day;
  return makeTime(Math.floor(at / 60), at % 60);
};
/** A time of day as its place on the axis: before the hour the day begins at it is the next morning's, below midnight. */
export const shownMinutes = (time: ClockTime): number => {
  const at = toMinutes(time);
  return at < axisStart() ? at + Duration.toMinutes(DAY_SPAN) : at;
};

export interface TimeBlock {
  readonly entry: Entry;
  readonly start: number;
  /** The end the plan has; one hour after the start when it has none. */
  readonly end: number;
  /** Where it was planned, when it is done and really took another time: the block stands where it really was and the plan is the dotted place. */
  readonly planned?: { readonly start: number; readonly end: number };
}

/**
 * The span a time and its end make on the axis: an hour long when the end is missing or not after the start. A time
 * before the hour the day begins at is the next morning's, so it stands below midnight (`shownMinutes`); its end is on
 * the same side, and a span that would pass the end of the axis stops there.
 */
export const spanOf = (
  from: ClockTime,
  to: ClockTime | undefined,
): { start: number; end: number } => {
  const day = Duration.toMinutes(DAY_SPAN);
  const start = Math.min(shownMinutes(from), axisEnd() - Duration.toMinutes(MIN_SPAN));
  const given = to === undefined ? undefined : toMinutes(to) + (start >= day ? day : 0);
  const end =
    given !== undefined && given > start
      ? Math.min(given, axisEnd())
      : Math.min(start + Duration.toMinutes(NEW_SPAN), axisEnd());
  return { start, end };
};

/**
 * The block of a plan at a time; `undefined` for a plan that is all day, over several days or has no time. A plan that is
 * done stands where it really was (`actual`); where it was planned stays as the trace when that is another place.
 */
export const blockOf = (entry: Entry): TimeBlock | undefined => {
  if (entry.when?.kind !== "timed") return undefined;
  const planned = spanOf(entry.when.start, entry.when.end);
  const actual =
    entry.state === "done" && entry.actual !== undefined
      ? spanOf(entry.actual.start, entry.actual.end)
      : undefined;
  return actual === undefined || (actual.start === planned.start && actual.end === planned.end)
    ? { entry, ...planned }
    : { entry, ...actual, planned };
};

/** How far down a block is drawn to: as far as the plan goes, and as far as its 44px press area needs. */
const drawnEnd = (block: TimeBlock): number => Math.max(block.end, block.start + TARGET_MINUTES);

export interface Placed {
  readonly block: TimeBlock;
  /** Its column among the `cols` that stand side by side. */
  readonly col: number;
  readonly cols: number;
}

export interface Cluster {
  /** The key of its first block: it names the cluster while it is opened out. */
  readonly key: string;
  readonly top: number;
  readonly placed: ReadonlyArray<Placed>;
  /** The plans past `SIDE_BY_SIDE` that are not drawn: `+N`. */
  readonly hidden: ReadonlyArray<TimeBlock>;
}

/**
 * Splits the blocks into the groups that overlap and gives each block its column. Two plans at the same time stand
 * side by side; three or more are two and `+N` until the group is opened out (`opened` holds the keys of the groups
 * that are), when they all stand side by side.
 */
export const layoutDay = (
  blocks: ReadonlyArray<TimeBlock>,
  opened: ReadonlySet<string> = new Set(),
): ReadonlyArray<Cluster> => {
  const sorted = blocks.toSorted(
    (a, b) => a.start - b.start || b.end - a.end || a.entry.key.localeCompare(b.entry.key),
  );
  const groups: Array<Array<TimeBlock>> = [];
  let reach = -1;
  for (const block of sorted) {
    const last = groups.at(-1);
    if (last !== undefined && block.start < reach) {
      last.push(block);
      reach = Math.max(reach, drawnEnd(block));
    } else {
      groups.push([block]);
      reach = drawnEnd(block);
    }
  }
  return groups.map((group): Cluster => {
    const ends: number[] = [];
    const columnOf = group.map((block) => {
      const free = ends.findIndex((end) => end <= block.start);
      const col = free === -1 ? ends.length : free;
      ends[col] = drawnEnd(block);
      return col;
    });
    const key = group[0]?.entry.key ?? "";
    const wide = ends.length;
    const limit = opened.has(key) ? wide : Math.min(wide, SIDE_BY_SIDE);
    const placed: Placed[] = [];
    const hidden: TimeBlock[] = [];
    group.forEach((block, index) => {
      const col = columnOf[index] ?? 0;
      if (col < limit) placed.push({ block, col, cols: limit });
      else hidden.push(block);
    });
    return { key, top: group[0]?.start ?? 0, placed, hidden };
  });
};

/**
 * Where a press at `minutes` puts a new block: at the half hour before it, an hour long. A plan that is there already
 * moves it to that plan's end, and a plan that comes sooner than the hour ends it there (a block is a quarter of an
 * hour at least).
 */
export const newSlot = (
  minutes: number,
  blocks: ReadonlyArray<TimeBlock>,
): { readonly start: number; readonly end: number } => {
  const snapStep = Duration.toMinutes(SNAP_STEP);
  const minSpan = Duration.toMinutes(MIN_SPAN);
  let start = Math.min(Math.floor(minutes / snapStep) * snapStep, axisEnd() - snapStep);
  for (;;) {
    const over = blocks.find((block) => block.start <= start && start < block.end);
    if (over === undefined) break;
    start = over.end;
  }
  start = Math.min(start, axisEnd() - minSpan);
  const last = lastEndFor(start);
  const next = Math.min(
    axisEnd(),
    ...blocks.filter((block) => block.start > start).map((block) => block.start),
  );
  const end = Math.min(start + Duration.toMinutes(NEW_SPAN), next, last);
  return { start, end: Math.max(end, Math.min(start + minSpan, last)) };
};

/**
 * Where the axis starts to be shown: an hour before now (today), or before the first plan, or at 8 in the morning; never
 * before the axis begins (the hour the day begins at).
 */
export const firstSight = (
  today: boolean,
  now: number,
  blocks: ReadonlyArray<TimeBlock>,
): number => {
  const first = blocks.reduce<number | undefined>(
    (soonest, block) => (soonest === undefined ? block.start : Math.min(soonest, block.start)),
    undefined,
  );
  const at = today ? now : (first ?? 8 * 60 + 60);
  return Math.max(axisStart(), at - 60);
};
