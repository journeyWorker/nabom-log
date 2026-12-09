/**
 * Round 3 of the design review of 2026.12.02-7, in a real Chrome over the mock server (`support/day-lab.ts`):
 *
 * - the form of one emotion closed by Esc, by its head's way back or by 나가기 gives the focus back to the row that
 *   opened it (J-10); jsdom does not drop the focus of what is taken out, so this is asked here;
 * - the look back opened by its address and closed gives the focus to the day's 돌아보기 (C-24), once only: the day come
 *   back to or reloaded keeps the focus where it is (review arch-7r3-01);
 * - with reduced motion the big face of the emotion step is the new one at the first frame, with no frame of an empty
 *   tile (C-23), also when the setting is turned on while the step is open (C-28);
 * - from 600px the form of one emotion over 감정 관리 darkens the window once: one scrim, over the dialog under it (C-25),
 *   and in the dark both frames have an edge (C-27).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const theLab = (): DayLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

const PAGE = "[data-scroll-restoration-id=page]";
const ROW = "[data-slot=reorder-row] button:not([data-move])";
const FORM_OPEN = `document.querySelector("${PAGE} h1")?.textContent === ${JSON.stringify(m.record_emotion_form_edit())}`;
const FORM_GONE = `document.querySelector("${PAGE}") === null`;
const ASKING = `document.querySelector("[role=alertdialog]") !== null`;
/** The focus is on the first row of 감정 관리, the one that opened the form. */
const FOCUS_ON_ROW = `document.activeElement === document.querySelector("${ROW}")`;

const pressButton = (tab: Tab, name: string): Promise<unknown> =>
  tab.evaluate(
    `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)}).click()`,
  );

/** 감정 관리, its first row focused and opened with Enter. */
const openFormByKeyboard = async (width: number, height: number): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/moods",
    width,
    height,
    "document.querySelectorAll('[data-slot=reorder-row]').length >= 8",
  );
  await tab.evaluate(`document.querySelector("${ROW}").focus()`);
  await tab.key("Enter");
  await untilTrue(tab, FORM_OPEN);
  // the form is drawn once its draft is read from the device
  await untilTrue(tab, `document.querySelector("${PAGE} input") !== null`);
  return tab;
};

describe("record.emotions.20: the form of one emotion gives the focus back to its row", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`record.emotions.20: at ${width}×${height} Esc closes the form and the row that opened it has the focus`, async () => {
      const tab = await openFormByKeyboard(width, height);
      await tab.key("Escape");
      await untilTrue(tab, FORM_GONE);
      await untilTrue(tab, FOCUS_ON_ROW, 3_000);
    }, 120_000);

    test(`record.emotions.20: at ${width}×${height} the head's way back, asked and left with 나가기, gives the focus to the row`, async () => {
      const tab = await openFormByKeyboard(width, height);
      await tab.evaluate(
        `(() => { const field = document.querySelector("${PAGE} input"); field.focus(); field.setSelectionRange(field.value.length, field.value.length); })()`,
      );
      await tab.type("들");
      await tab.evaluate(
        `document.querySelector(${JSON.stringify(`${PAGE} button[aria-label="${m.common_back()}"]`)}).click()`,
      );
      await untilTrue(tab, ASKING);
      await pressButton(tab, m.common_leave_go());
      await untilTrue(tab, FORM_GONE);
      await untilTrue(tab, FOCUS_ON_ROW, 3_000);
    }, 120_000);
  }
});

/** The day of today at 1440, its look back opened by its address and closed with Esc. */
const closeLookBackOpenedByAddress = async (): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/day",
    1440,
    900,
    "document.querySelector('[data-slot=face-slot]') !== null",
  );
  const today = await todayIn(tab);
  await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${today}/review`);
  await untilTrue(
    tab,
    `document.querySelector("${PAGE} h1")?.textContent.includes(" · ") === true`,
    90_000,
  );
  await tab.key("Escape");
  await untilTrue(tab, "!location.pathname.endsWith('/review')");
  return tab;
};

const FOCUS_ON_DOOR = "document.activeElement?.getAttribute('data-slot') === 'face-slot'";
/** Resolves after more frames than an opener is looked for (`opener-focus`, 60). */
const PAST_THE_LOOK =
  "new Promise((done) => { let left = 90; const next = () => (left -= 1) > 0 ? requestAnimationFrame(next) : done(true); requestAnimationFrame(next); })";

describe("app.review.15: the look back opened by its address gives the focus to the day's 돌아보기", () => {
  test("app.review.15: at 1440×900 the look back opened by /day/{today}/review and closed with Esc leaves the focus on 돌아보기", async () => {
    const tab = await closeLookBackOpenedByAddress();
    await untilTrue(tab, FOCUS_ON_DOOR, 3_000);
  }, 120_000);
});

describe("app.review.17: the focus is handed to 돌아보기 once", () => {
  test("app.review.17: at 1440×900 the day come back to from another tab, and the day reloaded, leave the focus where it is", async () => {
    const tab = await closeLookBackOpenedByAddress();
    await untilTrue(tab, FOCUS_ON_DOOR, 3_000);
    const day = await tab.evaluate<string>("location.pathname");
    // the focus is let go (nothing remembers 돌아보기 as the opener of the tab pressed), then the growth tab and back
    await tab.evaluate("document.activeElement.blur()");
    await tab.evaluate(`document.querySelector('nav a[href="/growth"]').click()`);
    await untilTrue(tab, "location.pathname === '/growth'");
    await tab.evaluate("history.back()");
    await untilTrue(
      tab,
      `location.pathname === ${JSON.stringify(day)} && document.querySelector('[data-slot=face-slot]') !== null`,
    );
    // an opener is looked for for 60 frames (`opener-focus`): past them, nothing gives 돌아보기 the focus
    await tab.evaluate(PAST_THE_LOOK);
    expect(await tab.evaluate<boolean>(FOCUS_ON_DOOR)).toBe(false);
    await tab.evaluate("location.reload()");
    await untilTrue(tab, "document.querySelector('[data-slot=face-slot]') !== null", 90_000);
    await tab.evaluate(PAST_THE_LOOK);
    expect(await tab.evaluate<boolean>(FOCUS_ON_DOOR)).toBe(false);
  }, 120_000);
});

/**
 * Another emotion pressed on the emotion step of today's look back at 390×844, with reduced motion asked for `before` the
 * look back is opened or `while` the step is open: the faces crossfade without leaving the fixed tile.
 */
const pressedFaceCrossfades = async (asked: "before" | "while"): Promise<void> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/day",
    390,
    844,
    "document.querySelector('[data-slot=face-slot]') !== null",
  );
  if (asked === "before") await tab.media({ reduceMotion: true });
  const today = await todayIn(tab);
  await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${today}/review`);
  const head = `document.querySelector("${PAGE} h1")?.textContent ?? ""`;
  await untilTrue(tab, `(${head}).includes(" · ")`, 90_000);
  const mood = ` · ${m.record_step_name_mood()} · `;
  // a day already written opens at its card: its face goes to the emotion step; a day with stickers begins before it
  if ((await tab.evaluate<string>(head)).includes(` · ${m.record_step_name_card()} · `))
    await tab.evaluate(
      `document.querySelector(${JSON.stringify(`${PAGE} [aria-label="${m.record_step_card()}"] button`)}).click()`,
    );
  else if (!(await tab.evaluate<string>(head)).includes(mood))
    await pressButton(tab, m.record_next());
  await untilTrue(tab, `(${head}).includes(${JSON.stringify(mood)})`);
  await untilTrue(
    tab,
    `(() => {
    const faces = document.querySelectorAll("[data-slot=mood-tile] img");
    const face = faces[0];
    return faces.length === 1 && face.naturalWidth > 0 && Number(getComputedStyle(face).opacity) > 0.99;
  })()`,
  );
  // the setting turned on while the step is open (C-28 of the design review of 2026.12.02-7, round 3)
  if (asked === "while") await tab.media({ reduceMotion: true });
  const frames = await tab.evaluate<
    ReadonlyArray<ReadonlyArray<readonly [string, number]>>
  >(`(async () => {
      /* each face in the tile, with how strongly it is drawn: the product of the opacities from it up to the tile */
      const read = () => [...document.querySelectorAll("[data-slot=mood-tile] img")].map((img) => {
        let strength = 1;
        for (let node = img; node !== null && node.getAttribute("data-slot") !== "mood-tile"; node = node.parentElement)
          strength *= Number(getComputedStyle(node).opacity);
        return [img.getAttribute("src"), strength];
      });
      const before = read()[0][0];
      document.querySelector(${JSON.stringify(`[aria-label="${m.record_mood_group()}"] [role=radio]:not([data-state=checked])`)}).click();
      const frames = [];
      const started = performance.now();
      await new Promise((done) => {
        const frame = () => {
          frames.push(read());
          if (performance.now() - started < 400) requestAnimationFrame(frame); else done();
        };
        requestAnimationFrame(frame);
      });
      return [[[before, 1]], ...frames];
    })()`);
  const [[before] = [], ...after] = frames;
  expect(
    after.some(
      (frame) =>
        frame.length === 2 &&
        frame.some(([src, strength]) => src === before?.[0] && strength > 0 && strength < 0.99),
    ),
    JSON.stringify({ before, first: after.slice(0, 6), final: after.at(-1) }),
  ).toBe(true);
  const final = after.at(-1);
  expect(final).toHaveLength(1);
  const [src, strength] = final?.[0] ?? ["", 0];
  expect(src).not.toBe(before?.[0]);
  expect(strength).toBeGreaterThan(0.99);
};

describe("app.review.16: with reduced motion the big face crossfades in place", () => {
  test(
    "app.review.16: at 390×844 another emotion fades in as the previous face fades out",
    () => pressedFaceCrossfades("before"),
    120_000,
  );
});

describe("app.review.18: reduced motion turned on while the emotion step is open is followed at once", () => {
  test(
    "app.review.18: at 390×844 a preference change applies the reduced fade to the next emotion",
    () => pressedFaceCrossfades("while"),
    120_000,
  );
});

describe("app.layout.21: in the dark the frames of the dialogs have an edge", () => {
  test("app.layout.21: at 1440×900 dark the dialog of 감정 관리 under the scrim and the form over it are each edged with the border role", async () => {
    const tab = await openFormByKeyboard(1440, 900);
    await tab.media({ dark: true });
    await untilTrue(tab, `document.documentElement.classList.contains("dark")`);
    const seen = await tab.evaluate<{ border: string; under: string; over: string }>(`(() => {
      const probe = document.createElement("div");
      probe.style.color = "var(--border)";
      document.body.append(probe);
      const border = getComputedStyle(probe).color;
      probe.remove();
      /* the frame of a dialog: the nearest box from its main up that is drawn with a shadow */
      const frame = (main) => {
        for (let node = main; node !== null; node = node.parentElement)
          if (getComputedStyle(node).boxShadow !== "none") return getComputedStyle(node).boxShadow;
        return "none";
      };
      return { border, under: frame(document.querySelector("main:not(${PAGE} main)")), over: frame(document.querySelector("${PAGE} main")) };
    })()`);
    // a ring of 1px in the border role, around each frame
    for (const shadow of [seen.under, seen.over])
      expect(shadow).toContain(`${seen.border} 0px 0px 0px 1px`);
  }, 120_000);
});

describe("app.layout.20: one scrim under the form over 감정 관리", () => {
  test("app.layout.20: at 1440×900 the form of one emotion over the dialog of 감정 관리 has one scrim, over the dialog under it", async () => {
    const tab = await openFormByKeyboard(1440, 900);
    await untilTrue(tab, `!document.documentElement.matches(":active-view-transition")`);
    const seen = await tab.evaluate<{ scrims: number; underCovered: boolean }>(`(() => {
      const probe = document.createElement("div");
      probe.style.background = "var(--stage-overlay)";
      document.body.append(probe);
      const scrim = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const scrims = [...document.querySelectorAll("body *")].filter((each) => getComputedStyle(each).backgroundColor === scrim);
      /* a point of 감정 관리's dialog that the form's dialog does not cover: what is drawn there is the scrim, over the dialog */
      const form = document.querySelector("${PAGE} main, ${PAGE} > *").getBoundingClientRect();
      const under = document.querySelector("main:not(${PAGE} main)").getBoundingClientRect();
      const y = Math.max(under.top + 4, form.bottom + 4) < under.bottom ? Math.max(under.top + 4, form.bottom + 4) : under.top + 4;
      const top = document.elementFromPoint(under.left + 4, y);
      return { scrims: scrims.length, underCovered: scrims.includes(top) };
    })()`);
    expect(seen.scrims).toBe(1);
    expect(seen.underCovered).toBe(true);
  }, 120_000);
});
