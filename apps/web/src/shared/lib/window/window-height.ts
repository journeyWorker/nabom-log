/**
 * Whether the window is short: under 480px tall and wider than tall, where it is one column with the tabs beside it (a
 * phone on its side, D54). A window that is under 480px tall and upright (a phone's page zoomed to 200%, 205 by 360) is
 * a narrow phone, not one on its side: its tabs stay under it. The height is the window's own, not what the soft keyboard leaves of it (D81): the app asks Android Chrome to
 * shrink the layout over the keyboard (`interactive-widget=resizes-content` in `index.html`, so a field and the button
 * under it stay in sight), and a media query on the height then answers for the keyboard too, which would put the tabs
 * beside a phone held upright for as long as it is typed in. So the height is kept here and the CSS reads it from the
 * root (`data-short`, the `rail`, `two`, `expanded` and `three` variants of `app/styles/index.css`), as the layout's
 * hook does (`window-class.ts`).
 *
 * The keyboard is told from what it does: it comes only for a field that takes typing, and it takes height and leaves the
 * width. Android Chrome makes the window lower over it; iPhone Safari leaves the window's height and only what is seen of
 * it (VisualViewport) is lower, so the height seen is the lower of the two. A window seen lower at the same width, not
 * zoomed, while such a field has the focus keeps the height it had; anything else (a turn, a fold, a window made lower or
 * higher, the keyboard going) is the window's new height. The keyboard going or coming is told to those who ask (`onWindowChange`, `isKeyboardUp`), as
 * the window becoming short or not is: a layer that the keyboard would leave no room (the evening question over the
 * day's foot) steps aside for as long as it is up. The window's own height is told too (`windowHeight`): a page laid out
 * on it (the look back's emotion, D132) keeps its size while the keyboard comes and goes.
 *
 * The keyboard goes with the focus, so it is read again each time the focus moves, not only when the window changes: a
 * field can keep the focus with no keyboard (put away with the phone's back) while the window gets lower for something
 * else (a call's pop-up, a split screen), which is the keyboard as far as the window can tell, and once the field lets
 * go of the focus no resize may ever come. While the keyboard goes the window is still lowered by it, on its way back
 * (Android Chrome tells it at 375 and then at 659): that is not the window's own height (a phone upright would be short
 * for a moment). So once the field lets go the window settles: the keyboard is still up, and the window keeps its own
 * height, until it is no longer lower or has stood as it is for `SETTLE_MS` (the keyboard did not lower it: the call's
 * pop-up stays), unless a field takes the focus first. What stepped aside comes back then, not as the field lets go: the
 * press that let it go is still under the finger, and is let go of on what it was pressed on (QA 2026.12.04-2 P2-1).
 */
import { Duration } from "effect";
import { afterDelay } from "../../runtime/index.ts";

const SHORT = 480;

/** How long a window still lower once the keyboard is told down must stand as it is to be the window's own: an Android or iPhone keyboard is gone in about 300ms. */
const SETTLE = Duration.millis(500);

/** Under 480px tall and wider than tall: a phone on its side. */
const isShort = (): boolean => height < SHORT && (width ?? 0) > height;

/** The inputs that take no typing: the focus on one brings up no keyboard. */
const UNTYPED: Readonly<Record<string, true>> = {
  button: true,
  checkbox: true,
  color: true,
  file: true,
  hidden: true,
  image: true,
  radio: true,
  range: true,
  reset: true,
  submit: true,
};

/** Whether `element` takes typing: the focus on it brings up the soft keyboard. */
export const takesTyping = (element: EventTarget | null): boolean =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && UNTYPED[element.type] !== true) ||
  (element instanceof HTMLElement && element.isContentEditable === true);

/** The width the height was read at; `undefined` until the window is first read. */
let width: number | undefined;
/** The window's own height. */
let height = 0;
/** Whether the soft keyboard is up, as far as the window can tell. */
let keyboardUp = false;
const told = new Set<() => void>();
/** The window settling once the keyboard is told down (see above); `undefined` when it is not. */
let settling: (() => void) | undefined;

/** `settled`: the window has stood as it is for `SETTLE` since the keyboard was told down, and is the window's own. */
const read = (settled: boolean): void => {
  const focused = document.activeElement;
  // a browser without the API (and jsdom) answers undefined, an old one null
  const seen = window.visualViewport ?? undefined;
  const seenHeight = Math.min(window.innerHeight, seen?.height ?? Infinity);
  /* a pinch makes what is seen smaller too, every way: that is no keyboard */
  const zoomed = seen !== undefined && Math.abs(seen.scale - 1) > 0.01;
  /* the window's height is whole pixels and what is seen of it is told in fractions (628.95 for a window of 629): lower is a whole pixel lower */
  const lower = window.innerWidth === width && !zoomed && height - seenHeight >= 1;
  const typing = lower && takesTyping(focused);
  const settles = !settled && !typing && lower && (keyboardUp || settling !== undefined);
  /* the field let go while the window is still lower: what stepped aside stays aside until the window is back or has
     settled, or a press that let the field go is let go of over what came back under the finger (QA 2026.12.04-2 P2-1) */
  const keyboard = typing || settles;
  settling?.();
  settling = undefined;
  const before = height;
  const widthBefore = width;
  if (settles) {
    settling = afterDelay(SETTLE, () => {
      settling = undefined;
      read(true);
    });
  } else if (!keyboard) {
    width = window.innerWidth;
    height = window.innerHeight;
  }
  const short = isShort();
  const root = document.documentElement;
  const shortChanged = root.hasAttribute("data-short") !== short;
  if (!shortChanged && keyboard === keyboardUp && height === before && width === widthBefore)
    return;
  if (shortChanged) root.toggleAttribute("data-short", short);
  keyboardUp = keyboard;
  for (const tell of told) tell();
};

const measure = (): void => {
  read(false);
};

/** Reads the window and follows it from now on (once); the app calls it before its first screen is drawn, so the CSS has it at the first frame. */
export const watchWindowHeight = (): void => {
  if (width !== undefined) return;
  measure();
  window.addEventListener("resize", measure);
  window.visualViewport?.addEventListener("resize", measure);
  document.addEventListener("focusin", measure);
  /* from one field to another the keyboard stays: the focusin that follows reads it, and nothing that steps aside for it comes back between */
  document.addEventListener("focusout", (event) => {
    if (!takesTyping(event.relatedTarget)) measure();
  });
};

/** Whether the window is short (it is read first if it has not been). */
export const isShortWindow = (): boolean => {
  watchWindowHeight();
  return isShort();
};

/** Whether the soft keyboard is up. */
export const isKeyboardUp = (): boolean => keyboardUp;

/** The window's own height: what it is without the soft keyboard, kept while the keyboard is up and while the window settles after it (D132). */
export const windowHeight = (): number => height;

/** Whether the window is wider than its own height (the keyboard's lowering of it does not count): a tablet or a screen on its side. */
export const isLandscapeWindow = (): boolean => (width ?? 0) > height;

/** `tell` is called each time the window becomes short or stops being short, each time the soft keyboard comes up or goes, and each time the window's own size changes. */
export const onWindowChange = (tell: () => void): (() => void) => {
  told.add(tell);
  return () => {
    told.delete(tell);
  };
};
