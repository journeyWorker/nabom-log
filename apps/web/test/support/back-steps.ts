/**
 * What the tests of the back over a layer do and read (`layer-back-browser`, `layer-stack-browser`): a press of the
 * mouse as a person makes it (the page gets a user activation, which Chrome asks of an entry it keeps for its back), and
 * the layers that stand.
 */
import { untilTrue } from "./day-lab.ts";
import type { Tab } from "./browser.ts";

/** Real time, on purpose: a back that must change nothing is given time to, and a layer its time to move. */
export const pause = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

export const SHEET = `document.querySelector("[role=dialog]")`;
export const QUESTION = `document.querySelector("[role=alertdialog]")`;
/** How many layers stand: sheets, screen-wide layers, the done scene, questions. */
export const LAYERS = `document.querySelectorAll("[role=dialog], [role=alertdialog]").length`;

/** The first element a person can press whose words, name or placeholder are `name`, and that is not held behind a layer. */
export const PRESSABLE = (name: string): string =>
  `[...document.querySelectorAll("button, a, input, [role=button], [role=tab], [role=link]")].find((each) => each.getClientRects().length > 0 && !each.closest("[inert]") && ((each.textContent ?? "").trim() === ${JSON.stringify(name)} || each.getAttribute("aria-label") === ${JSON.stringify(name)} || each.getAttribute("placeholder") === ${JSON.stringify(name)}))`;

/** A press of the mouse on the middle of what `element` (an expression of the page) finds, once it is there. */
export const pressAt = async (tab: Tab, element: string): Promise<void> => {
  await untilTrue(tab, `(${element}) !== undefined && (${element}) !== null`);
  const box = await tab.evaluate<{ x: number; y: number }>(
    `(() => { const r = (${element}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  );
  await tab.click(box.x, box.y);
};

export const press = (tab: Tab, name: string): Promise<void> => pressAt(tab, PRESSABLE(name));

export interface Place {
  readonly path: string;
  readonly layers: number;
}

/** The address the tab is on and how many layers stand. */
export const placeOf = (tab: Tab): Promise<Place> =>
  tab.evaluate<Place>(`({ path: location.pathname + location.search, layers: ${LAYERS} })`);
