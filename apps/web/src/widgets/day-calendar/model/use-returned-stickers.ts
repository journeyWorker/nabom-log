import { useMemo, useState } from "react";

/** The first sticker lands after the day page has left; the next ones follow 30ms apart. */
const LEAVE_MS = 150;
const STEP_MS = 30;

interface Track {
  readonly dayOpen: boolean;
  readonly month: string;
  /** The done plans as the calendar last knew them with no day page open. */
  readonly baseline: ReadonlySet<string> | null;
  /** The plans that became done while the day page was open, in the order the cells draw them. */
  readonly landing: ReadonlyArray<string>;
}

const EMPTY: ReadonlySet<string> = new Set();

const advance = (
  track: Track,
  dayOpen: boolean,
  month: string,
  done: ReadonlySet<string>,
): Track => {
  if (track.month !== month) return { dayOpen, month, baseline: done, landing: [] };
  if (dayOpen) {
    if (!track.dayOpen)
      return { ...track, dayOpen: true, baseline: track.baseline ?? done, landing: [] };
    return track.baseline === null ? { ...track, baseline: done } : track;
  }
  if (track.dayOpen) {
    const before = track.baseline ?? done;
    return {
      ...track,
      dayOpen: false,
      baseline: done,
      landing: [...done].filter((key) => !before.has(key)),
    };
  }
  const same =
    track.baseline !== null &&
    track.baseline.size === done.size &&
    [...done].every((key) => track.baseline?.has(key));
  return same ? track : { ...track, baseline: done };
};

/**
 * The plans that were done on the day page, to stick again on the calendar when it closes. While the day page is
 * open they stay `held` as empty places; when it closes each lands once with its `delays` (ms).
 */
export const useReturnedStickers = (
  done: ReadonlySet<string>,
  ready: boolean,
  dayOpen: boolean,
  month: string,
): { readonly held: ReadonlySet<string>; readonly delays: ReadonlyMap<string, number> } => {
  const [track, setTrack] = useState<Track>({ dayOpen: false, month, baseline: null, landing: [] });
  let current = track;
  if (ready) {
    const next = advance(track, dayOpen, month, done);
    if (next !== track) {
      setTrack(next);
      current = next;
    }
  }
  const held = useMemo(
    () =>
      current.dayOpen && current.baseline !== null
        ? new Set([...done].filter((key) => !(current.baseline as ReadonlySet<string>).has(key)))
        : EMPTY,
    [current.dayOpen, current.baseline, done],
  );
  const delays = useMemo(
    () => new Map(current.landing.map((key, index) => [key, LEAVE_MS + index * STEP_MS] as const)),
    [current.landing],
  );
  return { held, delays };
};
