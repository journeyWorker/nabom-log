import { useEffect, useState } from "react";

/**
 * True for the render where `value` is no longer what the last render saw, and for that commit only: what a
 * sticker or an arrow listens to so that it plays on the row that changed and on no other. The previous value is
 * state, not a ref written during render, so StrictMode's second render pass does not swallow the change.
 */
export const useJustChanged = <Value>(value: Value): boolean => {
  const [seen, setSeen] = useState(value);
  const [changed, setChanged] = useState(false);
  if (seen !== value) {
    setSeen(value);
    setChanged(true);
  }
  useEffect(() => {
    if (changed) setChanged(false);
  }, [changed]);
  return changed;
};
