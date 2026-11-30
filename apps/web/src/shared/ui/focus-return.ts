import { useLayoutEffect, useRef } from "react";

/**
 * Gives the focus back to what had it when a layer opened, when the layer closes. Radix gives it to the layer's
 * `Trigger`, and the app's layers have none: they are opened by a state (a row, a button of the screen). The opener is
 * taken as the layer opens, before the layer moves the focus into itself; a layer that closes hands the focus to it
 * (`onCloseAutoFocus`), or leaves it where it is when the opener is no longer on the page.
 */
export function useFocusReturn(open: boolean): (event: Event) => void {
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement)
      opener.current = document.activeElement;
  }, [open]);
  return (event) => {
    event.preventDefault();
    const element = opener.current;
    opener.current = null;
    if (element?.isConnected === true) element.focus({ preventScroll: true });
  };
}
