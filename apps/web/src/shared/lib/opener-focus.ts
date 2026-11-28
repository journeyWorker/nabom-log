import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

/**
 * Giving the focus back to what opened a page. The screen a page was opened from is drawn anew when the person comes
 * back, so its row or button is a new element: the one that opened the page is named before leaving
 * (`useRememberOpener`, and `openerProps` on the element), and found by that name when the screen is back
 * (`useRestoreOpener`). It is the history entry that is remembered, not the address: only coming back to that very
 * entry gives the focus back, and opening the same address anew does not.
 */
const ATTRIBUTE = "data-opener";
/** How long the screen is given to draw the opener again (its layer slides in, its rows are read): frames, about a second. */
const FRAMES = 60;

let remembered: { readonly entry: string; readonly id: string } | undefined;

/** Put on the element that opens a page, with a name that is the same each time the screen is drawn (a row's key). */
export const openerProps = (id: string): { readonly "data-opener": string } => ({
  [ATTRIBUTE]: id,
});

/** The function to call, with the opener's name, just before navigating to a page. */
export function useRememberOpener(): (id: string) => void {
  const router = useRouter();
  return (id) => {
    const entry = router.state.location.state.__TSR_key;
    remembered = entry === undefined ? undefined : { entry, id };
  };
}

/**
 * For a screen whose rows are links (`<Link>` has no press handler of ours): whatever holds the focus when a navigation
 * starts, if it carries an opener name (`openerProps`), is the opener of the page that opens. A pointer that does not
 * focus a link (Safari) leaves nothing remembered, and the focus is then where it was.
 */
export function useRememberFocusedOpener(): void {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe("onBeforeNavigate", () => {
        const entry = router.state.location.state.__TSR_key;
        const id = document.activeElement?.getAttribute(ATTRIBUTE);
        if (entry !== undefined && id !== null && id !== undefined) remembered = { entry, id };
      }),
    [router],
  );
}

/**
 * For a screen that pages open from: when it is drawn again as the history entry a page was opened from, its opener
 * gets the focus, without scrolling (the scroll is the router's).
 */
export function useRestoreOpener(): void {
  const router = useRouter();
  useEffect(() => {
    if (remembered === undefined) return;
    const { entry, id } = remembered;
    if (entry !== router.state.location.state.__TSR_key) return;
    let frame = 0;
    let tries = 0;
    const find = (): void => {
      const opener = [...document.querySelectorAll<HTMLElement>(`[${ATTRIBUTE}]`)].find(
        (element) => element.getAttribute(ATTRIBUTE) === id,
      );
      if (opener !== undefined) {
        opener.focus({ preventScroll: true });
        remembered = undefined;
      } else if ((tries += 1) < FRAMES) frame = requestAnimationFrame(find);
      else remembered = undefined;
    };
    find();
    return () => cancelAnimationFrame(frame);
  }, [router]);
}
