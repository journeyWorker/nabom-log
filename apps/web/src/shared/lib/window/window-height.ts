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
 * The keyboard is told from a window that was made lower by what it does: it comes only for a field that takes typing,
 * and it takes height and leaves the width. A window that loses height at the same width while such a field has the
 * focus keeps the height it had; anything else (a turn, a fold, a window made lower or higher, the keyboard going) is
 * the window's new height.
 */
const SHORT = 480;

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

/** The width the height was read at; `undefined` until the window is first read. */
let width: number | undefined;
/** The window's own height. */
let height = 0;
const told = new Set<() => void>();

const measure = (): void => {
  const focused = document.activeElement;
  const keyboard =
    window.innerWidth === width &&
    window.innerHeight < height &&
    (focused instanceof HTMLTextAreaElement ||
      (focused instanceof HTMLInputElement && UNTYPED[focused.type] !== true) ||
      (focused instanceof HTMLElement && focused.isContentEditable));
  if (!keyboard) {
    width = window.innerWidth;
    height = window.innerHeight;
  }
  const short = isShort();
  const root = document.documentElement;
  if (root.hasAttribute("data-short") === short) return;
  root.toggleAttribute("data-short", short);
  for (const tell of told) tell();
};

/** Reads the window and follows it from now on (once); the app calls it before its first screen is drawn, so the CSS has it at the first frame. */
export const watchWindowHeight = (): void => {
  if (width !== undefined) return;
  measure();
  window.addEventListener("resize", measure);
};

/** Whether the window is short (it is read first if it has not been). */
export const isShortWindow = (): boolean => {
  watchWindowHeight();
  return isShort();
};

/** `tell` is called each time the window becomes short or stops being short. */
export const onShortChange = (tell: () => void): (() => void) => {
  told.add(tell);
  return () => {
    told.delete(tell);
  };
};
