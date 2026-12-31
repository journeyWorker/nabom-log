/**
 * The second of two quick presses on one spot does not press what the first one brought there (D149). A finger that
 * presses `×` twice closes the screen once: the second press would otherwise land on whatever the screen behind has in
 * that place (`다음 주`, a tab, `저장`). It is asked here, once, for every screen: no button knows of it.
 *
 * A press is refused only when all of these hold:
 * - it is a finger's or a pen's. The keyboard sends no pointer press, and a screen reader's activation is sent as a
 *   mouse's (Chromium `simulated_event_util.cc`, WebKit `SimulatedClick.cpp`), so neither is ever refused;
 * - it follows the one before within `FOLLOWS_MS`, within `SPOT_PX` of it;
 * - the one before was a press (the finger was let go where it went down; a swipe, a drag or a scroll is none), and it
 *   moved the screen: an entry of the history was written (a screen, a page, a layer opened or left), or what was
 *   pressed is gone or inert (a view a part swaps by itself). A move inside a screen that leaves what was pressed there
 *   (a row that takes another row's place) is not that;
 * - what it lands on was not there, around that spot, when the one before went down. `다음 주` pressed again is the same
 *   button, and so is a tab.
 *
 * The times are the events' own (`timeStamp`), which a busy main thread does not stretch. `UIEvent.detail` is not used:
 * the Pointer Events specification leaves a pointer event's at 0, and a click's count is each browser's own (Chrome on
 * Android counts to 3 and starts over, only on a page it does not zoom by a double tap).
 */

import { Duration } from "effect";

/** From one press let go to the next going down: within this they are one gesture (Android's double tap is 300ms, WebKit's 350ms). */
const FOLLOWS = Duration.millis(350);
/** How far a finger that presses one spot twice lands from itself: about half of a 44px target. */
const SPOT_PX = 24;
/** What takes a press. */
const PRESSABLE = "button, a, label, input, textarea, select, [role=button], [role=link]";

interface Press {
  readonly x: number;
  readonly y: number;
  /** When it, or a press refused after it, was last down or let go. */
  at: number;
  /** What it was on. */
  readonly on: Element;
  /** What took a press at the spot and `SPOT_PX` around it as it went down. */
  readonly there: ReadonlySet<Element>;
  /** The history's state then: the browser gives another object after any write or traversal. */
  readonly entry: unknown;
}

/** The spot itself and eight points at `SPOT_PX` from it: no 44px target that reaches within that distance falls between them. */
const around = (x: number, y: number, on: Element): ReadonlySet<Element> => {
  const there = new Set([on]);
  const slant = SPOT_PX * Math.SQRT1_2;
  for (const [dx, dy] of [
    [0, 0],
    [SPOT_PX, 0],
    [-SPOT_PX, 0],
    [0, SPOT_PX],
    [0, -SPOT_PX],
    [slant, slant],
    [slant, -slant],
    [-slant, slant],
    [-slant, -slant],
  ] as const) {
    const element = document.elementFromPoint(x + dx, y + dy);
    if (element !== null) there.add(element.closest(PRESSABLE) ?? element);
  }
  return there;
};

/** Puts the rule on the window, before anything of a screen hears a press. Returns the way to take it off. */
export function installSecondPressGuard(): () => void {
  let last: Press | undefined;
  /* a refused press's click may still come. It can come after the next press has gone down (a finger let go and the
     next one down in the same millisecond), so it is that press being let go that gives up on it, not its going down */
  let refused = false;
  /* the press that is down is the refused one */
  let refusedDown = false;

  const down = (event: PointerEvent): void => {
    /* a second finger is no press of its own */
    if (!event.isPrimary) return;
    refusedDown = false;
    /* a mouse's click follows its press at once: nothing of an earlier press is waited for */
    if (event.pointerType === "mouse") refused = false;
    const { target, clientX: x, clientY: y, timeStamp: at } = event;
    if (event.pointerType === "mouse" || !(target instanceof Element)) {
      last = undefined;
      return;
    }
    const on = target.closest(PRESSABLE) ?? target;
    if (
      last !== undefined &&
      at - last.at <= Duration.toMillis(FOLLOWS) &&
      Math.hypot(x - last.x, y - last.y) <= SPOT_PX &&
      !last.there.has(on) &&
      /* the one before moved the screen */
      (window.history.state !== last.entry ||
        !last.on.isConnected ||
        last.on.closest("[inert]") !== null)
    ) {
      refused = true;
      refusedDown = true;
      last.at = at;
      /* nothing begins a hold, a drag or a dismissal with it */
      event.stopPropagation();
      return;
    }
    last = { x, y, at, on, there: around(x, y, on), entry: window.history.state };
  };
  const up = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    /* another press is let go: a refused one's click has come by now, or never will */
    if (!refusedDown) refused = false;
    if (last === undefined) return;
    /* a finger let go away from where it went down swiped or dragged: what comes after it is its own press */
    if (Math.hypot(event.clientX - last.x, event.clientY - last.y) > SPOT_PX) last = undefined;
    else last.at = event.timeStamp;
  };
  /* the finger went on to scroll: it was no press, and no click follows */
  const cancel = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    if (refusedDown) refused = false;
    last = undefined;
  };
  /* a field under a refused press does not take the focus (the keyboard would come up) */
  const mouseDown = (event: MouseEvent): void => {
    if (!refused) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const click = (event: MouseEvent): void => {
    /* `detail` 0 is a click no pointer made (the keyboard, `element.click()`): never the refused press's */
    if (!refused || event.detail === 0) return;
    refused = false;
    event.preventDefault();
    event.stopPropagation();
  };

  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("mousedown", mouseDown, true);
  window.addEventListener("click", click, true);
  return () => {
    window.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", cancel, true);
    window.removeEventListener("mousedown", mouseDown, true);
    window.removeEventListener("click", click, true);
  };
}
