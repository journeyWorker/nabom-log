import { Duration } from "effect";
import { monotonicMillis } from "../../runtime/index.ts";

/**
 * What a number may move for (D40, D86): only what the person did. A write the person makes (`useSync().write`) is told
 * here; a number that changes after it moves once for it, and a number that changes with no write before it (a read that
 * came late, another device's, a write the server did not take and the screen gives back, another day) is drawn at once.
 */
let last = Number.NEGATIVE_INFINITY;

/** How long after a write its change may be drawn: the overlay puts the write on the screen when the device has kept it. */
const SHOWN_WITHIN = Duration.millis(1500);

/** The latest write's time: what a new line takes as already used, so a write from before it was drawn moves nothing of it. */
export const lastPersonMove = (): number => last;

/** The person made a write now. */
export const tellPersonMove = (): void => {
  last = monotonicMillis();
};

/**
 * Whether a change seen now belongs to a write of the person that was not used for a change yet. `used` is what this
 * caller last took (the value this returns); take it again with the next call, so one write moves one change.
 */
export const takePersonMove = (used: number): { readonly moves: boolean; readonly used: number } =>
  last > used && monotonicMillis() - last < Duration.toMillis(SHOWN_WITHIN)
    ? { moves: true, used: last }
    : { moves: false, used };
