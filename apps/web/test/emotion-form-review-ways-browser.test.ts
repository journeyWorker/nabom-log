/**
 * The ways out of the form of one emotion and of the look back, in a real Chrome over the mock server
 * (`support/day-lab.ts`), round 2 of the design review of 2026.12.02-7:
 *
 * - a tab of the side navigation beside the form goes where it was pressed, asking first only when something was
 *   changed (J-6, D105's question, as beside every form);
 * - Esc takes the form alone, at 1440 and at 390, and asks first when something was changed (J-7, D107);
 * - the look back closed by Esc or by its `닫기` gives the focus back to the 돌아보기 that opened it (J-5, J-8); jsdom
 *   does not drop the focus of what turns inert, so this is asked here;
 * - the look back left for 감정 관리 from its emotion step is at that step again when the person comes back (J-9).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const PAGE = "[data-scroll-restoration-id=page]";
const FORM_OPEN = `document.querySelector("${PAGE} h1")?.textContent === ${JSON.stringify(m.record_emotion_form_edit())}`;
const FORM_GONE = `document.querySelector("${PAGE}") === null`;
const ASKING = `document.querySelector("[role=alertdialog]") !== null`;

const theLab = (): DayLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

/** 감정 관리 with the form of its first emotion open over it. */
const openForm = async (width: number, height: number): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/moods",
    width,
    height,
    "document.querySelectorAll('[data-slot=reorder-row]').length >= 8",
  );
  await tab.evaluate(
    `document.querySelector("[data-slot=reorder-row] button:not([data-move])").click()`,
  );
  await untilTrue(tab, FORM_OPEN);
  return tab;
};

/** Something typed at the end of the form's name. */
const changeName = async (tab: Tab): Promise<void> => {
  // the form is drawn once its draft is read from the device
  await untilTrue(tab, `document.querySelector("${PAGE} input") !== null`);
  await tab.evaluate(
    `(() => { const field = document.querySelector("${PAGE} input"); field.focus(); field.setSelectionRange(field.value.length, field.value.length); })()`,
  );
  await tab.type("테스트");
  await untilTrue(tab, `document.querySelector("${PAGE} input").value.endsWith("테스트")`);
};

const pressButton = (tab: Tab, name: string): Promise<unknown> =>
  tab.evaluate(
    `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)}).click()`,
  );

describe("record.emotions.17: a tab beside the form of one emotion goes where it was pressed", () => {
  test("record.emotions.17: at 1440×900 with the name changed, a press of the growth tab asks first, and 나가기 goes to the growth tab", async () => {
    const tab = await openForm(1440, 900);
    await changeName(tab);
    const at = await tab.evaluate<{ x: number; y: number }>(`(() => {
      const box = [...document.querySelectorAll("nav a")].find((each) => each.getAttribute("href") === "/growth").getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    })()`);
    await tab.click(at.x, at.y);
    await untilTrue(tab, ASKING);
    expect(await tab.evaluate<string>("location.pathname")).toBe("/moods");
    await pressButton(tab, m.common_leave_go());
    await untilTrue(tab, "location.pathname === '/growth'");
  }, 120_000);
});

describe("record.emotions.18: Esc takes the form of one emotion alone", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const)
    test(`record.emotions.18: at ${width}×${height} Esc closes the form back to 감정 관리, and with the name changed it asks first`, async () => {
      const tab = await openForm(width, height);
      await tab.key("Escape");
      await untilTrue(tab, FORM_GONE);
      expect(await tab.evaluate<string>("location.pathname")).toBe("/moods");
      expect(
        await tab.evaluate<number>("document.querySelectorAll('[data-slot=reorder-row]').length"),
      ).toBeGreaterThanOrEqual(8);
      // again, with something written: the question comes, and its own Esc keeps the form as it was
      await tab.evaluate(
        `document.querySelector("[data-slot=reorder-row] button:not([data-move])").click()`,
      );
      await untilTrue(tab, FORM_OPEN);
      await changeName(tab);
      await tab.key("Escape");
      await untilTrue(tab, ASKING);
      await tab.key("Escape");
      await untilTrue(tab, `!(${ASKING})`);
      expect(await tab.evaluate<boolean>(FORM_OPEN)).toBe(true);
      expect(await tab.evaluate<string>("location.pathname")).toBe("/moods");
    }, 120_000);
});

/** The day of today at 1440, its door to the look back focused and pressed with Enter. */
const openReviewByKeyboard = async (): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/day",
    1440,
    900,
    "document.querySelector('[data-slot=face-slot]') !== null",
  );
  await tab.evaluate("document.querySelector('[data-slot=face-slot]').focus()");
  await tab.key("Enter");
  await untilTrue(
    tab,
    `location.pathname.endsWith("/review") && document.querySelector("${PAGE} h1")?.textContent.includes(" · ") === true`,
  );
  return tab;
};

const FOCUS_ON_DOOR = "document.activeElement?.getAttribute('data-slot') === 'face-slot'";

describe("app.review.13: the focus is back on 돌아보기 when the look back closes", () => {
  test("app.review.13: at 1440×900 Esc closes the look back opened by Enter on 돌아보기, and 돌아보기 has the focus", async () => {
    const tab = await openReviewByKeyboard();
    await tab.key("Escape");
    await untilTrue(tab, "!location.pathname.endsWith('/review')");
    await untilTrue(tab, FOCUS_ON_DOOR, 3_000);
  }, 120_000);

  test("app.review.13: at 1440×900 the look back closed by its 닫기 or × gives the focus back to 돌아보기", async () => {
    const tab = await openReviewByKeyboard();
    const card = await tab.evaluate<boolean>(
      `document.querySelector(${JSON.stringify(`${PAGE} [aria-label="${m.record_step_card()}"]`)}) !== null`,
    );
    // the card's way out is the foot's 닫기; before it, the head's ×
    if (card) await pressButton(tab, m.common_close());
    else
      await tab.evaluate(
        `document.querySelector(${JSON.stringify(`${PAGE} button[aria-label="${m.common_close()}"]`)}).click()`,
      );
    await untilTrue(tab, "!location.pathname.endsWith('/review')");
    await untilTrue(tab, FOCUS_ON_DOOR, 3_000);
  }, 120_000);
});

describe("app.review.14: the look back is at its emotion step again after 감정 관리", () => {
  test("app.review.14: from the emotion step, 감정 관리 and its way back return to the emotion step, not the first", async () => {
    const tab = await openReviewByKeyboard();
    const head = () => tab.evaluate<string>(`document.querySelector("${PAGE} h1").textContent`);
    const mood = ` · ${m.record_step_name_mood()} · `;
    // a day already written opens at its card: its face goes to the emotion step; a day with stickers begins before it
    if ((await head()).includes(` · ${m.record_step_name_card()} · `))
      await tab.evaluate(
        `document.querySelector(${JSON.stringify(`${PAGE} [aria-label="${m.record_step_card()}"] button`)}).click()`,
      );
    else if (!(await head()).includes(mood)) await pressButton(tab, m.record_next());
    await untilTrue(
      tab,
      `document.querySelector("${PAGE} h1").textContent.includes(${JSON.stringify(mood)})`,
    );
    const before = await head();
    await pressButton(tab, m.record_manage());
    // 감정 관리 is drawn (its screen is loaded when it is first asked for) and the look back is gone
    await untilTrue(
      tab,
      `location.pathname === '/moods' && document.querySelector("${PAGE}") === null && [...document.querySelectorAll("h1")].some((title) => title.textContent === ${JSON.stringify(m.record_manage_title())})`,
    );
    await tab.evaluate(
      `document.querySelector(${JSON.stringify(`button[aria-label="${m.common_back()}"]`)}).click()`,
    );
    await untilTrue(
      tab,
      "location.pathname.endsWith('/review') && document.querySelector('[data-scroll-restoration-id=page] h1')?.textContent.includes(' · ') === true",
    );
    expect(await head()).toBe(before);
  }, 120_000);
});
