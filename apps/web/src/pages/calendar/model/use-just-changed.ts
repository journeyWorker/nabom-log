import { useState } from "react";

/**
 * True once `value` has changed while the row was on the screen: what a sticker listens to, as it is first drawn, so
 * that it lands on the row that was changed and on no other. The previous value is state, not a ref written during
 * render, so StrictMode's second render pass does not swallow the change.
 */
export const useJustChanged = <Value>(value: Value): boolean => {
  const [seen, setSeen] = useState({ value, changed: false });
  if (seen.value !== value) setSeen({ value, changed: true });
  return seen.changed;
};
