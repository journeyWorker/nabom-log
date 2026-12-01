/**
 * The time of a day as the contract has it, `HH:MM` on a 24-hour clock (`Time` of `@nabom/domain`), and as a person
 * reads it: `오전 9:00`, `오후 7:30 – 9:30`. The wheel of the time sheet rolls the three parts (오전·오후, the hour, the
 * minute), so the parts are made and taken apart here, once.
 */
import { m } from "../i18n/index.ts";

/** `HH:MM`. */
export type ClockTime = string;

export interface ClockParts {
  readonly pm: boolean;
  /** 1 to 12. */
  readonly hour: number;
  /** 0 to 59 (the wheel rolls them by five). */
  readonly minute: number;
}

/** The step of the minute wheel. */
export const MINUTE_STEP = 5;

const pad = (value: number): string => String(value).padStart(2, "0");

/** The 24-hour pieces of a time; a text that is no `HH:MM` is midnight (the contract never gives one). */
export const hoursAndMinutes = (time: ClockTime): { readonly h: number; readonly m: number } => {
  const [h, m] = time.split(":");
  return { h: Number(h ?? 0), m: Number(m ?? 0) };
};

export const makeTime = (hours: number, minutes: number): ClockTime =>
  `${pad(hours)}:${pad(minutes)}`;

export const partsOfTime = (time: ClockTime): ClockParts => {
  const { h, m } = hoursAndMinutes(time);
  return { pm: h >= 12, hour: h % 12 === 0 ? 12 : h % 12, minute: m };
};

export const timeOfParts = ({ pm, hour, minute }: ClockParts): ClockTime =>
  makeTime((hour % 12) + (pm ? 12 : 0), minute);

/** The latest time a plan can end at: five minutes before midnight, the last step of the wheel. */
const LAST_TIME = makeTime(23, 55);

/** An hour after `time`, which is where an end that was just turned on starts; the day's last step when that would pass midnight. */
export const anHourAfter = (time: ClockTime): ClockTime => {
  const { h, m } = hoursAndMinutes(time);
  return h + 1 > 23 ? LAST_TIME : makeTime(h + 1, m);
};

/** `오후 7:30`. */
export const formatClock = (time: ClockTime): string => {
  const { pm, hour, minute } = partsOfTime(time);
  return m.time_clock({
    meridiem: (pm ? m.time_pm : m.time_am)(),
    hour,
    minute: pad(minute),
  });
};

/** `오후 7시 30분`, `오전 10시`: a time as it is said, what a reader says of the time sheet. */
export const speakClock = (time: ClockTime): string => {
  const { pm, hour, minute } = partsOfTime(time);
  const meridiem = (pm ? m.time_pm : m.time_am)();
  return minute === 0
    ? m.time_spoken_hour({ meridiem, hour })
    : m.time_spoken({ meridiem, hour, minute });
};

/** `7:30`: a time that stands after another of the same half of the day. */
const formatPlain = (time: ClockTime): string => {
  const { hour, minute } = partsOfTime(time);
  return m.time_plain({ hour, minute: pad(minute) });
};

/** `오후 7:30`, or `오후 7:30 – 9:30` (the end leaves out its 오전·오후 when it is the start's). */
export const formatClockRange = (start: ClockTime, end?: ClockTime): string => {
  if (end === undefined) return formatClock(start);
  const sameHalf = partsOfTime(start).pm === partsOfTime(end).pm;
  return m.time_range({
    from: formatClock(start),
    to: sameHalf ? formatPlain(end) : formatClock(end),
  });
};
