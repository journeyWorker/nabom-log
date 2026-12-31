import { useCallback, useState } from "react";

/**
 * Whether a change of `value` is still to be drawn: true from the render where it is no longer what the row last saw
 * until the mark that draws it says so (`drawn`, the `onDrawn` of a `StickerStick`). A sticker reads it as it is first
 * drawn, so it lands once for each change, on the row that changed, and not again when its mark is drawn anew with
 * nothing changed. The previous value is state, not a ref written during render, so StrictMode's second render pass does
 * not swallow the change.
 */
export const useJustChanged = <Value>(value: Value): readonly [boolean, () => void] => {
  const [seen, setSeen] = useState({ value, changed: false });
  if (seen.value !== value) setSeen({ value, changed: true });
  const drawn = useCallback(
    () => setSeen((now) => (now.changed ? { ...now, changed: false } : now)),
    [],
  );
  return [seen.changed, drawn];
};
