// @vitest-environment jsdom
/**
 * The soft keyboard told as the phone has it: Android Chrome makes the window lower over it (the app asks it to,
 * `interactive-widget=resizes-content`), iPhone Safari does not and leaves the window's height as it is, only what is
 * seen of it (VisualViewport) is lower. Either way the keyboard is up for as long as a field that takes typing has the
 * focus, and what steps aside for it (the tab bar, the evening question) does on both phones.
 */
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

const HEIGHT = 844;

/** A window of 390 by `HEIGHT` and what is seen of it (`seen`, its VisualViewport), as a phone has them. */
const phone = () => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: HEIGHT });
  const seen = Object.assign(new EventTarget(), { width: 390, height: HEIGHT, scale: 1 });
  Object.defineProperty(window, "visualViewport", { configurable: true, value: seen });
  return {
    /** iPhone Safari: the window keeps its height, what is seen of it is `keyboard` px lower. */
    covered: (keyboard: number): void => {
      seen.height = HEIGHT - keyboard;
      seen.dispatchEvent(new Event("resize"));
    },
    /** Android Chrome: the window itself is `keyboard` px lower, and what is seen of it with it. */
    lowered: (keyboard: number): void => {
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: HEIGHT - keyboard,
      });
      seen.height = HEIGHT - keyboard;
      window.dispatchEvent(new Event("resize"));
      seen.dispatchEvent(new Event("resize"));
    },
    /** A pinch: what is seen is smaller every way, the window is as it was. */
    zoomed: (scale: number): void => {
      seen.scale = scale;
      seen.width = 390 / scale;
      seen.height = HEIGHT / scale;
      seen.dispatchEvent(new Event("resize"));
    },
  };
};

/** The module read anew (it keeps the window it measured once), and a field that takes typing with the focus. */
const typing = async () => {
  vi.resetModules();
  // dynamic on purpose: each phone is the module read anew, as a page opened on it reads it
  const window_ = await import("~/shared/lib/window/window-height.ts");
  window_.watchWindowHeight();
  const field = document.createElement("input");
  document.body.append(field);
  field.focus();
  return window_;
};

afterEach(() => {
  document.body.replaceChildren();
  Reflect.deleteProperty(window, "visualViewport");
});

describe("schedule.list-order.38: the soft keyboard on an iPhone", () => {
  test("schedule.list-order.38: with a field in focus, the keyboard that covers the foot of what is seen and leaves the window's height is up, and down again when it goes; on Android, where the window is lowered, the same; a pinch is no keyboard", async () => {
    const iphone = phone();
    const ios = await typing();
    iphone.covered(300);
    expect(ios.isKeyboardUp()).toBe(true);
    iphone.covered(0);
    expect(ios.isKeyboardUp()).toBe(false);
    iphone.zoomed(2);
    expect(ios.isKeyboardUp()).toBe(false);

    const android = phone();
    const chrome = await typing();
    android.lowered(300);
    expect(chrome.isKeyboardUp()).toBe(true);
    android.lowered(0);
    expect(chrome.isKeyboardUp()).toBe(false);
  });
});

describe("app.tabs.34: the keyboard goes with the focus", () => {
  test("app.tabs.34: a window made lower at the same width while a field has the focus and no keyboard is up (a call's pop-up, a split screen) is no keyboard once the field lets go of the focus, though the window says nothing more", async () => {
    const android = phone();
    const chrome = await typing();
    /* what the window cannot tell from the keyboard while the field has the focus */
    android.lowered(30);
    /* the person presses the day's name: the field lets go of the focus, and the window stays as it is */
    const name = document.createElement("h1");
    name.tabIndex = -1;
    document.body.append(name);
    name.focus();
    /* jsdom has no `isContentEditable`: what it answers for a heading is undefined, not false */
    expect(chrome.isKeyboardUp()).toBeFalsy();
  });
});
