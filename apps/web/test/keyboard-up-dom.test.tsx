// @vitest-environment jsdom
/**
 * The soft keyboard told as the phone has it: Android Chrome makes the window lower over it (the app asks it to,
 * `interactive-widget=resizes-content`), iPhone Safari does not and leaves the window's height as it is, only what is
 * seen of it (VisualViewport) is lower. Either way the keyboard is up for as long as a field that takes typing has the
 * focus, and what steps aside for it (the tab bar, the evening question) does on both phones.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

const HEIGHT = 844;

/** The window's own sizes, put back after each test: `phone` stands others in their place. */
const { innerWidth, innerHeight } = Object.getOwnPropertyDescriptors(window);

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
    /** Android Chrome, the keyboard gone: the window is its height again and what is seen of it a fraction of a pixel under it (the emulator's window of 629 is seen 628.95 tall). */
    returned: (under: number): void => {
      Object.defineProperty(window, "innerHeight", { configurable: true, value: HEIGHT });
      seen.height = HEIGHT - under;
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
  vi.useRealTimers();
  document.body.replaceChildren();
  Object.defineProperties(window, { innerWidth, innerHeight });
  Reflect.deleteProperty(window, "visualViewport");
});

/** The field that has the focus (`typing`'s). */
const field = (): HTMLInputElement => {
  const focused = document.activeElement;
  if (!(focused instanceof HTMLInputElement)) throw new Error("no field has the focus");
  return focused;
};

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
  /* a field let go starts the window's 500ms settling: on the fake clock it is dropped with the test (`afterEach`), and
     cannot land on the document of the next test (review arch-tabbar-04) */
  beforeEach(() => {
    vi.useFakeTimers();
  });

  test("app.tabs.34: a window made lower at the same width while a field has the focus and no keyboard is up (a call's pop-up, a split screen) is no keyboard once the field lets go of the focus, with nothing else taking it and the window saying nothing more", async () => {
    const android = phone();
    const chrome = await typing();
    /* what the window cannot tell from the keyboard while the field has the focus */
    android.lowered(30);
    expect(chrome.isKeyboardUp()).toBe(true);
    /* the person presses where nothing takes the focus: the field lets it go, and no element is given it */
    field().blur();
    /* the window is still lower: what stepped aside stays aside under the finger that let the field go (QA 2026.12.04-2 P2-1) */
    expect(chrome.isKeyboardUp()).toBe(true);
    /* and is back once the window has stood as it is (500ms) */
    vi.advanceTimersByTime(500);
    expect(chrome.isKeyboardUp()).toBe(false);
  });

  test("app.tabs.34: from one field to another with the keyboard up, the keyboard stays up and nothing that steps aside for it is told to come back", async () => {
    const android = phone();
    const chrome = await typing();
    android.lowered(300);
    let told = 0;
    chrome.onWindowChange(() => {
      told += 1;
    });
    const next = document.createElement("input");
    document.body.append(next);
    next.focus();
    expect(chrome.isKeyboardUp()).toBe(true);
    expect(told).toBe(0);
  });

  test("app.tabs.34: a field let go while the keyboard is up does not make an upright phone a short window while the keyboard goes, nor on the way down", async () => {
    const android = phone();
    const chrome = await typing();
    /* 844 → 311: the keyboard of the QA phones, a window wider than tall for as long as it is up */
    android.lowered(533);
    expect(chrome.isKeyboardUp()).toBe(true);
    field().blur();
    expect(chrome.isShortWindow()).toBe(false);
    /* the keyboard going: the window at 375 on its way back to 844 (as the emulator's) */
    android.lowered(469);
    expect(chrome.isShortWindow()).toBe(false);
    android.lowered(0);
    expect(chrome.isShortWindow()).toBe(false);
    expect(chrome.isKeyboardUp()).toBe(false);
  });

  test("app.tabs.34: on a call that left the window 30px lower, the field let go, then written in again and its keyboard put away with back (the field keeps the focus): the keyboard is down", async () => {
    const android = phone();
    const chrome = await typing();
    android.lowered(30);
    field().blur();
    /* the window stands as it is: it is the window's own now */
    vi.advanceTimersByTime(1000);
    const again = document.createElement("input");
    document.body.append(again);
    again.focus();
    android.lowered(30 + 300);
    expect(chrome.isKeyboardUp()).toBe(true);
    android.lowered(30);
    expect(chrome.isKeyboardUp()).toBe(false);
  });

  test("app.tabs.34: the keyboard put away with back while the field keeps the focus is down, though what is seen of the window is told a fraction of a pixel under its height", async () => {
    const android = phone();
    const chrome = await typing();
    android.lowered(300);
    expect(chrome.isKeyboardUp()).toBe(true);
    android.returned(0.048);
    expect(chrome.isKeyboardUp()).toBe(false);
  });

  test("app.tabs.34: a split screen that left a window under 480px tall and wider than tall while a field had the focus is a short window once the field lets go and the window stands", async () => {
    const android = phone();
    const chrome = await typing();
    android.lowered(544);
    field().blur();
    vi.advanceTimersByTime(1000);
    expect(chrome.isShortWindow()).toBe(true);
    expect(document.documentElement.hasAttribute("data-short")).toBe(true);
  });
});
