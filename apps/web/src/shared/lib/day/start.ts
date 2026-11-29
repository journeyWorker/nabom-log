import { useSyncExternalStore } from "react";

/**
 * The hour the person's day begins at (D65): "today" changes then, and the hours before it are yesterday's. It is the
 * person's own (the profile has it), kept on the device as the last one read so that a closed app with no connection
 * still knows what today is. A whole hour from 0 to 23; six until one is chosen.
 */
export const DEFAULT_DAY_START = 6;

const KEY = "nabom.day-start.v1";

const valid = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 23;

const kept = (): number => {
  try {
    const held = Number(localStorage.getItem(KEY));
    return localStorage.getItem(KEY) !== null && valid(held) ? held : DEFAULT_DAY_START;
  } catch {
    // failure-policy: a device that keeps nothing begins the day at the usual hour
    return DEFAULT_DAY_START;
  }
};

let hour = kept();
const listeners = new Set<() => void>();

/** The hour the day begins at, now. */
export const dayStartHour = (): number => hour;

/** The minute of the calendar day the person's day begins at. */
export const dayStartMinutes = (): number => hour * 60;

/** The hour was read from the profile or chosen: what today is changes with it. */
export const setDayStart = (next: number): void => {
  if (!valid(next) || next === hour) return;
  hour = next;
  try {
    localStorage.setItem(KEY, String(next));
  } catch {
    // failure-policy: the hour stands for this visit; the profile has it for the next
  }
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The hour the day begins at, drawn again when it changes. */
export const useDayStart = (): number =>
  useSyncExternalStore(subscribe, dayStartHour, dayStartHour);
