/**
 * What the browser has and jsdom has not, put in before any screen is read (import this first): the device's database
 * (`fake-indexeddb`, the one Dexie opens), `matchMedia` that a test can answer, the two observers, and the scroll calls
 * a screen makes. A test of a screen is `// @vitest-environment jsdom`; no other test runs in one.
 */
import "fake-indexeddb/auto";
import { configure } from "@testing-library/react";

/**
 * `findBy` and `waitFor` wait up to 5 s, not the 1 s they are given: a test file runs beside as many others as the machine has
 * cores (two on the CI's runner), and a screen that a starved process draws late is the same screen. A wait ends as soon as
 * what it waits for is there, so only a test that fails waits longer.
 */
configure({ asyncUtilTimeout: 5000 });

/** What the device says about itself, by media query: a test turns one on to make the device a phone that is set to reduce motion, or an installed app. */
const asked = new Set<string>();

/** Whoever listens to a media query is told when the answer changes (`motion` reads the setting once and then only listens). */
const listening = new Set<{ readonly media: string; readonly listener: EventListener }>();

/** The window the device is: a phone upright until a test says otherwise (`device.viewport`). */
const window_ = { width: 390, height: 844 };

/** One media feature as the device answers it: the widths and heights read against the window, the rest against what a test turned on. */
const featureHolds = (feature: string): boolean => {
  const size = /^\(\s*(min|max)-(width|height)\s*:\s*(\d+)px\s*\)$/.exec(feature);
  if (size !== null) {
    const [, bound, axis, limit] = size;
    const value = axis === "width" ? window_.width : window_.height;
    return bound === "min" ? value >= Number(limit) : value <= Number(limit);
  }
  return (
    (asked.has("reduce") &&
      feature.includes("prefers-reduced-motion") &&
      !feature.includes("no-preference")) ||
    (asked.has("standalone") && feature.includes("display-mode: standalone"))
  );
};

/** A media query: its comma-separated alternatives, each an `and` of features. */
const matchesNow = (query: string): boolean =>
  query.split(",").some((alternative) =>
    alternative
      .split(/\s+and\s+/)
      .map((part) => part.trim())
      .every(featureHolds),
  );

const turn = (name: string, on: boolean): void => {
  if (asked.has(name) === on) return;
  if (on) asked.add(name);
  else asked.delete(name);
  for (const { listener } of listening) listener(new Event("change"));
};

export const device = {
  /** The device is set to reduce motion (`prefers-reduced-motion: reduce`). */
  reduceMotion: (on: boolean): void => turn("reduce", on),
  /** The window is this many px wide and tall (a fold, an unfold, a turn, the soft keyboard): every media query on width and height answers for it, and the window says it was resized. */
  viewport: (width: number, height: number): void => {
    if (window_.width === width && window_.height === height) return;
    window_.width = width;
    window_.height = height;
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
    window.dispatchEvent(new Event("resize"));
    for (const { listener } of listening) listener(new Event("change"));
  },
  /** An unfolded tablet or a landscape one (1024 x 768) when on, a phone upright when off. */
  wide: (on: boolean): void => device.viewport(on ? 1024 : 390, on ? 768 : 844),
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
HTMLImageElement.prototype.decode = () => Promise.resolve();

Element.prototype.scrollIntoView = () => {};
Element.prototype.scrollTo = function scrollTo(this: Element, options?: ScrollToOptions | number) {
  if (typeof options === "object") this.scrollTop = options.top ?? this.scrollTop;
};
window.scrollTo = () => {};
