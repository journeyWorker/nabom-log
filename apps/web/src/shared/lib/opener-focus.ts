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

/** The key of a history state that names the opener of a screen reached by a page's way out with nothing behind it. */
const HANDED = "opener";

/**
 * The state (as the router's updater of it) for the move that leaves a page opened by its address to the screen it
 * belongs to (its `fallback`): that screen gives the focus to the opener named, as if the page had been opened from it
 * (C-24 of the design review of 2026.12.02-7: the look back opened by its address and closed leaves the focus on the
 * day's 돌아보기).
 */
export const openerState =
  (id: string) =>
  <State extends object>(state: State): State & { readonly opener: string } => ({
    ...state,
    [HANDED]: id,
  });

/** The entry whose handed opener was taken (the screen and the app's frame both look, at one arrival): it is taken once. */
let handedTaken: string | undefined;

/**
 * The handed opener is the arrival's, not the entry's: once taken it is let go of the entry's state (the entry is put
 * back without it), so coming back to the entry from another screen, or reloading it, does not give the focus again
 * (review arch-7r3-01).
 */
const letGoOfHanded = (router: ReturnType<typeof useRouter>): void => {
  const { href, state } = router.history.location;
  if (!(HANDED in state)) return;
  router.history.replace(
    href,
    Object.fromEntries(Object.entries(state).filter(([key]) => key !== HANDED)),
    { ignoreBlocker: true },
  );
  router.history.flush();
};

/** Looks for the opener of the entry the router is on; gives it the focus when it is drawn (a screen is given about a second to draw it). Returns the way to stop looking. */
const restore = (router: ReturnType<typeof useRouter>): (() => void) | undefined => {
  const here = router.state.location.state;
  const kept =
    remembered !== undefined && remembered.entry === here.__TSR_key ? remembered.id : undefined;
  const handed =
    kept === undefined && HANDED in here && here.__TSR_key !== handedTaken
      ? here[HANDED]
      : undefined;
  const id = kept ?? (typeof handed === "string" ? handed : undefined);
  if (id === undefined) return undefined;
  let frame = 0;
  let tries = 0;
  const find = (): void => {
    const opener = [...document.querySelectorAll<HTMLElement>(`[${ATTRIBUTE}]`)].find(
      (element) => element.getAttribute(ATTRIBUTE) === id,
    );
    if (opener !== undefined) opener.focus({ preventScroll: true });
    else if ((tries += 1) < FRAMES) {
      frame = requestAnimationFrame(find);
      return;
    }
    if (kept !== undefined) remembered = undefined;
    else {
      /* let go once the looking is over, not before: letting it go moves the router, and the frame's restore stops the
         looking that is under way at each move (review arch-036-02) */
      handedTaken = here.__TSR_key;
      letGoOfHanded(router);
    }
  };
  find();
  return () => cancelAnimationFrame(frame);
};

/**
 * For a screen that pages open from: when it is drawn again as the history entry a page was opened from, its opener
 * gets the focus, without scrolling (the scroll is the router's).
 */
export function useRestoreOpener(): void {
  const router = useRouter();
  useEffect(() => restore(router), [router]);
}

/**
 * For the frame that stays while its screens change (the app shell, which holds the side navigation): whenever the
 * router has settled on the entry a page was opened from, the opener has the focus, wherever it is drawn.
 */
export function useRestoreOpenerOnReturn(): void {
  const router = useRouter();
  useEffect(() => {
    let stop: (() => void) | undefined;
    const off = router.subscribe("onResolved", () => {
      stop?.();
      stop = restore(router);
    });
    return () => {
      off();
      stop?.();
    };
  }, [router]);
}
