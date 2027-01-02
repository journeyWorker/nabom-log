import { useEffect, useState } from "react";

/** The frame that is up once the picture of a change is out: the third one after it, as `holdFades` counts them (`app/router.tsx`). */
const FRAMES = 3;

/**
 * `value`, and for a change that `moves` what it was before until the picture of that change is out. The clock of a move
 * goes from the draw that asks for it, and where that draw is a whole screen's (another week is another day's page) its
 * first frame comes with most of the move gone by, if not all. What moves asks for its new value here: it stands as it
 * was while the rest is drawn, and then moves in a draw of its own. Any other change is given at once.
 */
export function useAfterDrawn<Value>(value: Value, moves: (from: Value, to: Value) => boolean) {
  const [shown, setShown] = useState(value);
  const waits = shown !== value && moves(shown, value);
  if (shown !== value && !waits) setShown(value);
  useEffect(() => {
    if (!waits) return undefined;
    let left = FRAMES;
    let frame = requestAnimationFrame(function next() {
      left -= 1;
      if (left === 0) setShown(value);
      else frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [waits, value]);
  return waits ? shown : value;
}
