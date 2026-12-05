/**
 * What a person would see blink. A place on the screen (a row, a sticker, a number, a band) is watched from before the
 * press until the server's answer has been read back, at every change of the DOM (finer than a frame: two looks a
 * browser would draw in one frame are two here). What it looked like each time it changed is kept, and so is which
 * elements stood in it. A write that is drawn at once and stays as drawn has the look before the press and the look
 * after it, and one element all along; a look it had and lost (the row went back for a moment), a look nobody asked
 * for, or a place drawn by a new element again (the row left and came back, so what plays when a row appears plays
 * again) is a blink, and `looksLike` names it.
 */
import { expect, onTestFinished } from "vite-plus/test";

/** What a place looked like: its words, as a person reads them. `null` is "nothing there". */
export type Look = string | null;

export interface Place {
  /** Every look the place had, in order, a repeat of the one before it left out. */
  readonly looks: () => ReadonlyArray<Look>;
  /** Every element that stood in the place, in the order they came. */
  readonly elements: () => ReadonlyArray<Element>;
}

const wordsOf = (element: Element): string =>
  (element.textContent ?? "").replaceAll(/\s+/g, " ").trim();

/**
 * Watches the place `find` names (it is asked again at every change of the page). `look` says what counts as its
 * look; the default is its words. The watch ends with the test.
 */
export const watchPlace = (
  find: () => Element | null,
  look: (element: Element) => string = wordsOf,
): Place => {
  const looks: Array<Look> = [];
  const elements: Array<Element> = [];
  const sample = (): void => {
    const element = find();
    const now = element === null ? null : look(element);
    if (looks.length === 0 || looks[looks.length - 1] !== now) looks.push(now);
    if (element !== null && !elements.includes(element)) elements.push(element);
  };
  const observer = new MutationObserver(sample);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
  });
  sample();
  onTestFinished(() => observer.disconnect());
  return { looks: () => [...looks], elements: () => [...elements] };
};

/** The place is exactly these looks in this order, and one element drew it. */
export const looksLike = (place: Place, ...expected: ReadonlyArray<Look>): void => {
  expect(place.looks()).toEqual(expected);
  expect(place.elements().length).toBeLessThanOrEqual(1);
};

/** The first element that `selector` names with `text` in its words. */
export const withWords = (selector: string, text: string) => (): Element | null =>
  [...document.querySelectorAll(selector)].find((each) => wordsOf(each).includes(text)) ?? null;

/** The element whose label starts with `label`, as the mark of a row or the cell of a day has it. */
export const labeled = (label: RegExp) => (): Element | null =>
  [...document.querySelectorAll("[aria-label]")].find((each) =>
    label.test(each.getAttribute("aria-label") ?? ""),
  ) ?? null;

/** The label of an element, as a reader is told it. */
export const labelOf = (element: Element): string => element.getAttribute("aria-label") ?? "";

/** The count of skeletons drawn now: a place held and not yet drawn (`LocalWait`) is not one. */
export const skeletonsDrawn = (): Element | null => {
  const count = document.createElement("i");
  count.textContent = String(
    document.querySelectorAll("[data-slot=skeleton]:not(.invisible, .invisible *, [inert] *)")
      .length,
  );
  return count;
};
