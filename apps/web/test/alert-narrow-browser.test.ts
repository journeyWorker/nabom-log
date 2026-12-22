/**
 * The `Alert` with buttons in a narrow column, in a real Chrome over the app's style sheet (`support/appbar-probe/alerts.tsx`):
 * a fold's pane is 273px wide while the window is 617px, and there the buttons stood beside the words and left them a
 * syllable a line. The column decides, not the window. jsdom has no layout: the places are asked here.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, untilTrue, type AppBarLab } from "./support/appbar-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: AppBarLab | undefined;
beforeAll(async () => {
  lab = await openAppBarLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const open = async (window: number): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.open("alerts", window);
  await untilTrue(tab, `[...document.images].every((image) => image.naturalWidth > 0)`);
  return tab;
};

interface Placed {
  /** Where the buttons stand: beside the words, or under them. */
  readonly buttons: "beside" | "under";
  /** The width the words have. */
  readonly words: number;
  /** Nothing of the card is wider than the card. */
  readonly whole: boolean;
}

/** The card `name` in a column `width` px wide. */
const placed = async (tab: Tab, name: "compact" | "full" | "ask", width: number): Promise<Placed> =>
  tab.evaluate<Placed>(`(() => {
    document.querySelector("[data-alerts]").style.width = "${width}px";
    const card = document.querySelector("[data-card=${name}] [data-slot=alert]");
    const words = card.querySelector("[data-slot=alert-description]").parentElement.getBoundingClientRect();
    const action = card.querySelector("[data-slot=alert-action]").getBoundingClientRect();
    return {
      buttons: action.top >= words.bottom ? "under" : "beside",
      words: words.width,
      whole: card.scrollWidth <= card.clientWidth,
    };
  })()`);

describe("an alert's buttons go under its words where the column cannot keep both", () => {
  test("in a fold's 273px pane the failed photo's words have the card's width, in the day's strip and elsewhere", async () => {
    const tab = await open(617);
    for (const card of ["compact", "full"] as const) {
      const found = await placed(tab, card, 273);
      expect(found).toMatchObject({ buttons: "under", whole: true });
      expect(found.words).toBeGreaterThan(200);
    }
  }, 60_000);

  test("on a phone 384 or 402 wide the failed photo's words are not squeezed beside its two buttons", async () => {
    // the day's column is the window less 16px on each side
    for (const window of [384, 402]) {
      const found = await placed(await open(window), "compact", window - 32);
      expect(found).toMatchObject({ buttons: "under", whole: true });
      expect(found.words).toBeGreaterThan(280);
    }
  }, 60_000);

  test("a window from 640px does not keep the buttons beside words in a narrow box", async () => {
    const tab = await open(900);
    // 208px: the notice under the album's add button
    for (const width of [208, 273]) {
      const found = await placed(tab, "full", width);
      expect(found).toMatchObject({ buttons: "under", whole: true });
      expect(found.words).toBeGreaterThanOrEqual(144);
    }
  }, 60_000);

  test("where there is room the buttons stay beside the words", async () => {
    const tab = await open(900);
    for (const card of ["compact", "full", "ask"] as const)
      expect(await placed(tab, card, 448)).toMatchObject({ buttons: "beside", whole: true });
    // the evening question on a 360px phone is one row
    const phone = await open(360);
    expect(await placed(phone, "ask", 328)).toMatchObject({ buttons: "beside", whole: true });
  }, 60_000);

  test("a picture that has not loaded does not decide where the buttons are (D40)", async () => {
    const tab = await open(617);
    for (const width of [300, 310, 320, 328, 343]) {
      const drawn = await placed(tab, "ask", width);
      await tab.evaluate(`document.querySelector("[data-card=ask] img").style.width = "0px"`);
      expect((await placed(tab, "ask", width)).buttons).toBe(drawn.buttons);
      await tab.evaluate(`document.querySelector("[data-card=ask] img").style.width = ""`);
    }
  }, 60_000);
});
