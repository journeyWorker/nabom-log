/**
 * What the browser has and jsdom has not, put in before any screen is read (import this first): the device's database
 * (`fake-indexeddb`, the one Dexie opens), `matchMedia` that a test can answer, the two observers, and the scroll calls
 * a screen makes. A test of a screen is `// @vitest-environment jsdom`; no other test runs in one.
 */
import "fake-indexeddb/auto";

/** What the device says about itself, by media query: a test turns one on to make the device a phone that is set to reduce motion, or an installed app. */
const asked = new Set<string>();

/** Whoever listens to a media query is told when the answer changes (`motion` reads the setting once and then only listens). */
const listening = new Set<{ readonly media: string; readonly listener: EventListener }>();

const matchesNow = (query: string): boolean =>
  (asked.has("reduce") &&
    query.includes("prefers-reduced-motion") &&
    !query.includes("no-preference")) ||
  (asked.has("standalone") && query.includes("display-mode: standalone")) ||
  (asked.has("wide") && query.includes("min-width: 840px"));

const turn = (name: string, on: boolean): void => {
  if (asked.has(name) === on) return;
  if (on) asked.add(name);
  else asked.delete(name);
  for (const { listener } of listening) listener(new Event("change"));
};

export const device = {
  /** The device is set to reduce motion (`prefers-reduced-motion: reduce`). */
  reduceMotion: (on: boolean): void => turn("reduce", on),
  /** The window is 840px wide or more (an unfolded tablet, a landscape one): `(min-width: 840px)`. */
  wide: (on: boolean): void => turn("wide", on),
  /** The app runs from the home screen (`display-mode: standalone`). */
  standalone: (on: boolean): void => turn("standalone", on),
};

window.matchMedia = (query: string): MediaQueryList => {
  const own = new Map<
    EventListenerOrEventListenerObject,
    { media: string; listener: EventListener }
  >();
  return {
    get matches() {
      return matchesNow(query);
    },
    media: query,
    onchange: null,
    addEventListener: (_: string, listener: EventListenerOrEventListenerObject) => {
      const call: EventListener =
        typeof listener === "function" ? listener : (event) => listener.handleEvent(event);
      const entry = { media: query, listener: call };
      own.set(listener, entry);
      listening.add(entry);
    },
    removeEventListener: (_: string, listener: EventListenerOrEventListenerObject) => {
      const entry = own.get(listener);
      if (entry !== undefined) listening.delete(entry);
      own.delete(listener);
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  };
};

class Observer {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}
globalThis.ResizeObserver ??= Observer as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver ??= Observer as unknown as typeof IntersectionObserver;

Element.prototype.scrollIntoView = () => {};
window.scrollTo = () => {};
