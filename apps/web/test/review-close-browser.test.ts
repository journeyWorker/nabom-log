/**
 * The look back closed, in a real Chrome over the mock server (`support/day-lab.ts`): whichever way it is closed and
 * however soon after it was opened, the day comes in one page transition (D137), and a second press or the phone's back
 * that comes with the close goes no further than the screen the look back was opened from.
 *
 * The transitions are asked of the browser and not of the frames, which a loaded machine drops: which ones the page
 * started, which screen each drew over which, whether it was made `ready`, and which fades were on the page then.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
// the browser's own back works in the profile's own context only: the tabs are closed, not the profile renewed
afterEach(async () => {
  await lab?.closeTabs();
});
afterAll(async () => {
  await lab?.quit();
});

const PAGE = "[data-scroll-restoration-id=page]";
const DOOR = `document.querySelector('[data-opener="face-spot"]')`;
const REVIEW_GONE = `!location.pathname.endsWith("/review") && document.querySelector("${PAGE}") === null`;
const STILL = `!document.documentElement.matches(":active-view-transition")`;
/** Every transition noted (`NOTES_TRANSITIONS`) has ended. */
const ENDED = `${STILL} && window.__transitions.every((each) => "ready" in each)`;
/** The foot's `닫기` of the card, there once the look back is drawn at its card. */
const FOOT_CLOSE = `[...document.querySelectorAll("${PAGE} button")].find((button) => button.textContent.trim() === ${JSON.stringify(m.common_close())})`;
const headButton = (label: string): string =>
  `document.querySelector(${JSON.stringify(`${PAGE} button[aria-label="${label}"]`)})`;

/** What is drawn: `other` is a screen that is neither (the calendar, growth). */
type Screen = "day" | "review" | "other";

/** One page transition: the screen before and after its own update, and the fades it had once it was ready (the length in ms). */
interface Transition {
  readonly from: Screen;
  readonly to: Screen;
  readonly ready: boolean;
  readonly leaving?: number;
  readonly entering?: number;
}

/**
 * From before the app's own scripts: notes every transition the page starts in `window.__transitions`, each screen that is
 * drawn in `window.__screens` and each entry a traversal lands on in `window.__landed`, with how many transitions had
 * started by the last landing (`window.__before`): the window's listeners are called in the order they were added, so this
 * one hears a landing before the router does. A transition's update waits for `window.__drawing` when a test holds it
 * (`HOLD_DRAWING`).
 */
const NOTES_TRANSITIONS = `(() => {
  window.__transitions = [];
  window.__screens = [];
  window.__landed = [];
  const screen = () => (document.querySelector("${PAGE}") !== null ? "review" : ${DOOR} !== null ? "day" : "other");
  new MutationObserver(() => {
    const now = screen();
    if (window.__screens.at(-1) !== now) window.__screens.push(now);
  }).observe(document, { childList: true, subtree: true });
  addEventListener("popstate", () => {
    window.__landed.push(location.pathname);
    window.__before = window.__transitions.length;
  });
  const start = Document.prototype.startViewTransition;
  Document.prototype.startViewTransition = function (asked) {
    const noted = {};
    window.__transitions.push(noted);
    const update = async () => {
      noted.from = screen();
      await window.__drawing;
      await asked.update();
      noted.to = screen();
    };
    const made = start.call(this, { ...asked, update });
    made.ready.then(
      () => {
        const fades = document.getAnimations();
        const length = (name, of) => fades.find((each) => each.animationName === name && of(each.effect))?.effect.getTiming().duration;
        noted.leaving = length("nabom-page-out", (effect) => effect.pseudoElement === "::view-transition-old(root)");
        noted.entering = length("nabom-page-in", (effect) => effect.target.id === "root" && !effect.pseudoElement);
        noted.ready = true;
      },
      () => { noted.ready = false; },
    );
    return made;
  };
})()`;

/** The next screen waits to be drawn from here until `window.__draw()`: what is drawn stays. */
const HOLD_DRAWING = `(() => {
  const { promise, resolve } = Promise.withResolvers();
  window.__drawing = promise;
  window.__draw = resolve;
})()`;

const CLOSED: Transition = { from: "review", to: "day", ready: true, leaving: 150, entering: 200 };
const CLOSED_REDUCED: Transition = { ...CLOSED, leaving: 100, entering: 150 };

const openAt = async (path: string, ready: string): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(path, 384, 778, ready, NOTES_TRANSITIONS);
  await untilTrue(tab, STILL);
  return tab;
};

const press = async (tab: Tab, element: string): Promise<void> => {
  const { x, y } = await tab.evaluate<{ x: number; y: number }>(`(() => {
    const box = ${element}.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  await tab.click(x, y);
};

const headSays = (tab: Tab, step: string, within?: number): Promise<boolean> =>
  untilTrue(
    tab,
    `document.querySelector("${PAGE} h1")?.textContent.includes(${JSON.stringify(` · ${step} · `)}) === true`,
    within,
  );

/** The look back of a day with an emotion, opened from the day by its door and come to rest at its card. */
const openReview = async (tab: Tab): Promise<void> => {
  await press(tab, DOOR);
  await headSays(tab, m.record_step_name_card());
  await untilTrue(tab, `document.querySelector("[data-slot=day-card] button") !== null`);
  await untilTrue(tab, STILL);
};

/** From the card to the emotion's step, by the face of the card. */
const toMood = async (tab: Tab): Promise<void> => {
  await tab.evaluate(`document.querySelector("[data-slot=day-card] button").click()`);
  await headSays(tab, m.record_step_name_mood());
};

const toFirstStep = async (tab: Tab): Promise<void> => {
  await toMood(tab);
  await tab.evaluate(`${headButton(m.common_back())}.click()`);
  await headSays(tab, m.record_step_name_today());
};

/** The transitions of the page from here until the look back is gone and nothing moves. */
const transitionsOf = async (
  tab: Tab,
  close: () => Promise<unknown>,
): Promise<ReadonlyArray<Transition>> => {
  await tab.evaluate("window.__transitions.length = 0");
  await close();
  await untilTrue(tab, REVIEW_GONE);
  await untilTrue(tab, ENDED);
  return tab.evaluate("window.__transitions");
};

const WAYS: ReadonlyArray<{
  readonly way: string;
  readonly before: (tab: Tab) => Promise<void>;
  readonly close: (tab: Tab) => Promise<unknown>;
}> = [
  {
    way: "the card's 닫기",
    before: async () => {},
    close: (tab) => press(tab, FOOT_CLOSE),
  },
  { way: "×", before: toMood, close: (tab) => press(tab, headButton(m.common_close())) },
  { way: "Esc", before: toMood, close: (tab) => tab.key("Escape") },
  {
    way: "← at the first step",
    before: toFirstStep,
    close: (tab) => press(tab, headButton(m.common_back())),
  },
  { way: "the phone's back at the first step", before: toFirstStep, close: (tab) => tab.back() },
];

describe("the look back closes in one page transition", () => {
  test.each(WAYS)(
    "$way",
    async ({ before, close }) => {
      const tab = await openAt("/day", `${DOOR} !== null`);
      await openReview(tab);
      await before(tab);
      expect(await transitionsOf(tab, () => close(tab))).toEqual([CLOSED]);
    },
    120_000,
  );

  test("opened by its address, with no screen behind it", async () => {
    const tab = await openAt("/day", `${DOOR} !== null`);
    const day = await todayIn(tab);
    await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
    // a new document, as long as the lab gives a first screen
    await headSays(tab, m.record_step_name_card(), 90_000);
    await untilTrue(tab, `document.querySelector("[data-slot=day-card] button") !== null`);
    await toMood(tab);
    expect(await transitionsOf(tab, () => press(tab, headButton(m.common_close())))).toEqual([
      CLOSED,
    ]);
    expect(await tab.evaluate<string>("location.pathname")).toBe(`/day/${day}`);
  }, 120_000);

  test("with reduced motion, in the short fade", async () => {
    const tab = await openAt("/day", `${DOOR} !== null`);
    await tab.media({ reduceMotion: true });
    await openReview(tab);
    await toMood(tab);
    expect(await transitionsOf(tab, () => press(tab, headButton(m.common_close())))).toEqual([
      CLOSED_REDUCED,
    ]);
  }, 120_000);

  /*
   * A look back opened again has its reads already: its steps' entries are added in the very commit that draws it, and the
   * move that opened it is overtaken before its end. The router's own last finished move is the day's until the move to
   * the last of those entries has ended, and a close in that while went to the day with no transition. Here nothing more
   * is drawn once the look back is: asked by the router's last move, that one would be a second transition, which waits,
   * so the close always comes before its end.
   */
  test("opened again and closed before the move that opened it has ended", async () => {
    const tab = await openAt("/day", `${DOOR} !== null`);
    await openReview(tab);
    await transitionsOf(tab, () => press(tab, FOOT_CLOSE));
    const seen = await transitionsOf(tab, async () => {
      const added = await tab.evaluate<boolean>(`(() => {
        const { promise, resolve } = Promise.withResolvers();
        let added;
        const drawn = new MutationObserver(() => {
          if (added === undefined && document.querySelector("${PAGE}") !== null) {
            added = history.state.review !== undefined;
            ${HOLD_DRAWING};
          }
          const close = ${FOOT_CLOSE};
          if (added === undefined || close === undefined) return;
          drawn.disconnect();
          addEventListener("popstate", () => resolve(added), { once: true });
          close.click();
        });
        drawn.observe(document.body, { childList: true, subtree: true });
        ${DOOR}.click();
        return promise;
      })()`);
      expect(added, "the entries came with the look back itself").toBe(true);
      await tab.evaluate("window.__draw()");
    });
    // what started once the close had landed is the close's own
    const before = await tab.evaluate<number>("window.__before");
    expect(seen.slice(before)).toEqual([CLOSED]);
    expect(before, "the look back was opened in one transition").toBe(1);
  }, 120_000);
});

test("the pen on the face of the card opens the emotion, as the face does", async () => {
  const tab = await openAt("/day", `${DOOR} !== null`);
  await openReview(tab);
  await press(tab, `document.querySelector("[data-slot=day-card] button > :last-child")`);
  await headSays(tab, m.record_step_name_mood());
}, 120_000);

describe("app.review.23: a close ends at the screen the look back was opened from", () => {
  /** Growth, the calendar, the day, then the look back at its emotion: two screens before the day it closes to. */
  const twoScreensBefore = async (): Promise<Tab> => {
    const tab = await openAt(
      "/growth",
      // the screen itself, not the frame that stands while the app opens: that one's tabs are drawn again with the screen
      `document.querySelector("main:not([aria-busy])") !== null && document.querySelector('nav:not([inert]) a[href="/calendar"]') !== null`,
    );
    for (const to of ["/calendar", "/day"]) {
      await tab.evaluate("window.__transitions.length = 0");
      await press(tab, `document.querySelector('nav:not([inert]) a[href="${to}"]')`);
      // the address changes before the transition starts: it is over once there was one and it has ended
      await untilTrue(
        tab,
        `location.pathname === "${to}" && window.__transitions.length > 0 && ${ENDED}`,
        90_000,
      );
    }
    await untilTrue(tab, `${DOOR} !== null`);
    await openReview(tab);
    await toMood(tab);
    return tab;
  };

  /** The page's own steps of the history wait from here, as on a slow phone, until `window.__letGo()`. */
  const HOLD_STEPS = `(() => {
    const { go } = History.prototype;
    const held = [];
    History.prototype.go = (delta) => void held.push(delta);
    window.__letGo = () => {
      History.prototype.go = go;
      for (const delta of held) history.go(delta);
    };
  })()`;
  const PRESS_CLOSE = `${headButton(m.common_close())}.click()`;

  /** `close` ends at the day the look back was opened from, drawn once and by one transition, with no other screen drawn on the way. */
  const endsAtTheDay = async (tab: Tab, close: () => Promise<unknown>): Promise<void> => {
    // the emotion is the second step: the day is two entries before it
    const day = (await tab.evaluate<number>("history.state.__TSR_index")) - 2;
    await tab.evaluate("window.__screens = ['review']; window.__landed = []");
    const seen = await transitionsOf(tab, close);
    await untilTrue(tab, `location.pathname === "/day" && ${DOOR} !== null`);
    expect(await tab.evaluate<number>("history.state.__TSR_index")).toBe(day);
    // one that the next came over before it was ready was never seen
    expect(seen.filter(({ ready }) => ready)).toEqual([CLOSED]);
    expect(await tab.evaluate<ReadonlyArray<Screen>>("window.__screens")).toEqual([
      "review",
      "day",
    ]);
    // the look back is gone, and what it refused with it: the next back is the person's own, and the calendar is drawn.
    // Not the address alone, which a refused back changes for a moment too
    await tab.back();
    await untilTrue(
      tab,
      `location.pathname === "/calendar" && document.querySelector("${PAGE}") === null && ${DOOR} === null`,
    );
  };

  test("app.review.23: Esc pressed twice", async () => {
    const tab = await twoScreensBefore();
    await endsAtTheDay(tab, () => Promise.all([tab.key("Escape"), tab.key("Escape")]));
  }, 120_000);

  test("app.review.23: × pressed twice before the history moves", async () => {
    const tab = await twoScreensBefore();
    await endsAtTheDay(tab, () => tab.evaluate(`(${PRESS_CLOSE}, ${PRESS_CLOSE})`));
  }, 120_000);

  test("app.review.23: the phone's back lands before the step of ×", async () => {
    const tab = await twoScreensBefore();
    await endsAtTheDay(tab, async () => {
      await tab.evaluate(`(${HOLD_STEPS}, ${PRESS_CLOSE})`);
      await tab.back();
      // the back took the step before; the two entries × asked for are counted from there, one past the day
      await untilTrue(tab, "window.__landed.length === 1");
      await tab.evaluate("window.__letGo()");
      await untilTrue(tab, `window.__landed.includes("/calendar")`);
    });
  }, 120_000);

  test("app.review.23: the phone's back lands after the step of ×, before the day is drawn", async () => {
    const tab = await twoScreensBefore();
    await endsAtTheDay(tab, async () => {
      await tab.evaluate(`(${HOLD_DRAWING}, ${PRESS_CLOSE})`);
      await untilTrue(tab, `window.__landed.at(-1) === "/day"`);
      // the way back from the calendar is slow too: the next screen is drawn with the history still there
      await tab.evaluate(HOLD_STEPS);
      await tab.back();
      await untilTrue(tab, `window.__landed.at(-1) === "/calendar"`);
      await tab.evaluate("window.__draw()");
      await untilTrue(tab, `document.querySelector("${PAGE}") === null`);
      await tab.evaluate("window.__letGo()");
    });
  }, 120_000);

  test("app.review.23: a layer closed with Esc and the look back closed before the layer's entry is gone", async () => {
    const tab = await twoScreensBefore();
    // on to the photos, with one to see large
    for (const [name, step] of [
      [m.record_choose(), m.record_step_name_line()],
      [m.record_next(), m.record_step_name_diary()],
    ] as const) {
      await tab.evaluate(
        `[...document.querySelectorAll("${PAGE} button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)}).click()`,
      );
      await headSays(tab, step);
    }
    const photo = `document.querySelector(${JSON.stringify(`${PAGE} button[aria-label="${m.record_photo_open({ n: 1 })}"]`)})`;
    await untilTrue(
      tab,
      `document.querySelector("section:has(textarea) input[type=file]") !== null`,
    );
    await tab.evaluate(`(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      canvas.getContext("2d").fillRect(0, 0, 64, 64);
      const bytes = await (await fetch(canvas.toDataURL("image/jpeg"))).blob();
      const picked = new DataTransfer();
      picked.items.add(new File([bytes], "photo.jpg", { type: "image/jpeg" }));
      const input = document.querySelector("section:has(textarea) input[type=file]");
      input.files = picked.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    // the first photo loads what makes it small: as long as the lab gives a first screen
    await untilTrue(tab, `${photo} !== null`, 90_000);
    const step = await tab.evaluate<number>("history.state.__TSR_index");
    // pressed by its own click: the step may still be sliding in under the mouse
    await tab.evaluate(`${photo}.click()`);
    await untilTrue(
      tab,
      `document.querySelector("[role=dialog]") !== null && history.state.__TSR_index === ${step + 1}`,
    );
    await tab.evaluate("window.__landed = []");
    await transitionsOf(tab, async () => {
      await tab.evaluate(HOLD_STEPS);
      await tab.key("Escape");
      await untilTrue(tab, `document.querySelector("[role=dialog]") === null`);
      expect(await tab.evaluate<number>("history.state.__TSR_index")).toBe(step + 1);
      await tab.key("Escape");
      await tab.evaluate("window.__letGo()");
    });
    await untilTrue(tab, `location.pathname === "/day" && ${DOOR} !== null`);
    // the photos are the fourth step
    expect(await tab.evaluate<number>("history.state.__TSR_index")).toBe(step - 4);
    expect((await tab.evaluate<ReadonlyArray<string>>("window.__landed")).at(-1)).toBe("/day");
  }, 180_000);
});
