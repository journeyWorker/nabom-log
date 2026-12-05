import { useLayoutEffect, useRef, type RefObject } from "react";
import { takesTyping } from "../lib/window/index.ts";

/**
 * Gives the focus back to what had it when a layer opened, when the layer closes. Radix gives it to the layer's
 * `Trigger`, and the app's layers have none: they are opened by a state (a row, a button of the screen). The opener is
 * taken as the layer opens, before the layer moves the focus into itself; a layer that closes hands the focus to it
 * (`onCloseAutoFocus`), or leaves it where it is when the opener is no longer on the page.
 *
 * A field is the exception when the layer was closed with no key (a press, the phone's back): the focus on a field
 * raises the soft keyboard, and the person who pressed `돌아가기` had put it down (the first back of a write screen) and
 * did not ask for it again. Whoever closes a layer with a key (Esc, Enter on a button) is a person who works with the
 * keyboard and needs the focus where it was (WAI-ARIA dialog: the focus returns to the element that had it), so for a
 * key it goes back to a field too. The phone's back is no key: it is a move of the history and sends the page none.
 *
 * `layer` is the layer's own element when it is drawn as it opens (a page, `PageShell`): what is inside it is never its
 * opener, so the opener is kept when the layer is opened again over itself (React's development run mounts every
 * effect twice, the second time with the focus already on the layer's name).
 */
export function useFocusReturn(
  open: boolean,
  layer?: RefObject<HTMLElement | null>,
): (event: Event) => void {
  const opener = useRef<HTMLElement | null>(null);
  const keyed = useRef(false);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const active = document.activeElement;
    if (active instanceof HTMLElement && layer?.current?.contains(active) !== true)
      opener.current = active;
    keyed.current = false;
    const note = (): void => {
      keyed.current = true;
    };
    document.addEventListener("keydown", note, true);
    return () => document.removeEventListener("keydown", note, true);
  }, [open, layer]);
  return (event) => {
    event.preventDefault();
    const element = opener.current;
    opener.current = null;
    if (element?.isConnected !== true || element.closest("[inert]") !== null) return;
    if (!keyed.current && takesTyping(element)) return;
    element.focus({ preventScroll: true });
  };
}
