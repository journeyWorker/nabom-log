/**
 * The head of an entered screen while another one takes its place (D137), in a real Chrome over the mock server
 * (`support/day-lab.ts`): the bar's paper and the arrow of the way back are whole in every frame of the page's fades, and
 * the name of the screen left crosses over to the name of the screen entered. What is read is the picture the window
 * shows, not a style: the fades are stopped as they start and put at each frame of theirs in turn, so no frame is one the
 * machine was too slow to draw.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.closeTabs();
});
afterAll(async () => {
  await lab?.quit();
});

/** From before the app's own scripts: once `window.__stops` is set, all that moves by itself as a page's move begins to fade (its fades, and what a page of its own plays as it comes) is stopped at its first moment (`window.__fades`). */
const STOPS_FADES = `(() => {
  const start = Document.prototype.startViewTransition;
  Document.prototype.startViewTransition = function (asked) {
    return start.call(this, {
      ...asked,
      update: async () => {
        await asked.update();
        if (!window.__stops) return;
        /* the app holds them until the third frame of the new screen, and lets go of them in it */
        let frame = 0;
        const look = () => {
          frame += 1;
          if (frame < 3) return requestAnimationFrame(look);
          const fades = document.getAnimations();
          for (const each of fades) { each.pause(); each.currentTime = 0; }
          window.__fades = fades;
        };
        requestAnimationFrame(look);
      },
    });
  };
})()`;

const STILL = `!document.documentElement.matches(":active-view-transition")`;
const HEAD = `[...document.querySelectorAll("#root [data-slot=app-bar]")].at(-1)`;
const BACK = `${HEAD}.querySelector("button[aria-label='${m.common_back()}']")`;
const NAME = `${HEAD}.querySelector("h1").textContent`;
/** The last move faded the whole of the screen entered in, its head too. */
const FADES_WHOLE = `window.__fades.some((each) => each.animationName === "nabom-page-in" && each.effect.target.id === "root")`;
/** What a page plays as it comes has ended. */
const SETTLED = `Promise.allSettled(document.getAnimations().filter((each) => each.effect.getComputedTiming().endTime !== Infinity).map((each) => each.finished)).then(() => true)`;
/** What shows of the entered screen's body, 0 to 1. */
const BODY = `(() => {
  let seen = 1;
  for (let at = [...document.querySelectorAll("[data-arrive]")].at(-1); at !== null; at = at.parentElement)
    seen *= Number(getComputedStyle(at).opacity);
  return seen;
})()`;

/** The frames of the longer fade (200ms) on a display of 60 pictures a second, and its end. */
const FRAMES = [...Array.from({ length: 13 }, (_, frame) => frame * 16), 200];

/** What the window shows of a head: the colours of a strip of its bare paper, of its arrow (none where it has no way back) and of its name's place. */
interface Head {
  readonly paper: ReadonlyArray<number>;
  readonly arrow: ReadonlyArray<number>;
  readonly name: ReadonlyArray<number>;
}

const headOf = async (tab: Tab): Promise<Head> => {
  const png = (await tab.screenshot()).toString("base64");
  return tab.evaluate<Head>(`(async () => {
    const bytes = Uint8Array.from(atob("${png}"), (each) => each.charCodeAt(0));
    const picture = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
    canvas.drawImage(picture, 0, 0);
    const colours = (x, y, width, height) =>
      [...canvas.getImageData(Math.round(x), Math.round(y), width, height).data].filter((_, at) => at % 4 !== 3);
    const bar = ${HEAD}.getBoundingClientRect();
    const arrow = ${BACK}?.querySelector("svg").getBoundingClientRect();
    return {
      paper: colours(bar.x + 60, bar.y + 2, 200, 4),
      arrow: arrow === undefined ? [] : colours(arrow.x, arrow.y, 24, 24),
      name: colours(bar.x + 60, bar.y + 12, 200, 32),
    };
  })()`);
};

const minus = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): ReadonlyArray<number> =>
  a.map((each, at) => each - (b[at] ?? 0));
const dot = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): number =>
  a.reduce((sum, each, at) => sum + each * (b[at] ?? 0), 0);

/** How far `seen` is on its way from `from` (0) to `to` (1). */
const along = (
  seen: ReadonlyArray<number>,
  from: ReadonlyArray<number>,
  to: ReadonlyArray<number>,
): number => {
  const way = minus(to, from);
  return dot(minus(seen, from), way) / dot(way, way);
};

/** What was read of a move, a number for each frame of the fades. */
interface Move {
  /** How strong the arrow is: 1 as it stands, 0 when it is bare paper. */
  readonly arrow: ReadonlyArray<number>;
  /** The same of the screen left, before the move: the arrow whole, but smaller when it is sunk under a finger. */
  readonly left: number;
  /** How far the bare paper of the bar is from its own colour, at the most (of 255). */
  readonly paper: ReadonlyArray<number>;
  /** How far the name is on its way from the one left to the one entered. */
  readonly name: ReadonlyArray<number>;
  /** How much of the entered screen's body shows. */
  readonly body: ReadonlyArray<number>;
}

/** Presses `door` and reads the head in every frame of the fades, between how it stood before and stands after. */
const move = async (tab: Tab, door: string, arrives: string): Promise<Move> => {
  const before = await headOf(tab);
  await tab.evaluate(
    `(() => { window.__fades = undefined; window.__stops = true; ${door}.click(); })()`,
  );
  await untilTrue(tab, `window.__fades !== undefined && ${NAME} === ${JSON.stringify(arrives)}`);
  const frames: Array<{ readonly head: Head; readonly body: number }> = [];
  for (const at of FRAMES) {
    await tab.evaluate(
      `new Promise((drawn) => { for (const each of window.__fades) each.currentTime = ${at}; requestAnimationFrame(() => requestAnimationFrame(drawn)); })`,
    );
    frames.push({ head: await headOf(tab), body: await tab.evaluate<number>(BODY) });
  }
  // one that goes round for ever has no end to be put at
  await tab.evaluate(
    "for (const each of window.__fades) if (each.effect.getComputedTiming().endTime === Infinity) each.play(); else each.finish()",
  );
  await untilTrue(tab, STILL);
  const after = await headOf(tab);
  const paper = Array.from({ length: after.arrow.length }, (_, at) => after.paper[at % 3] ?? 0);
  return {
    arrow: frames.map(({ head }) => along(head.arrow, paper, after.arrow)),
    left: along(before.arrow, paper, after.arrow),
    paper: frames.map(({ head }) =>
      Math.max(...minus(head.paper, after.paper).map((each) => Math.abs(each))),
    ),
    name: frames.map(({ head }) => along(head.name, before.name, after.name)),
    body: frames.map(({ body }) => body),
  };
};

/** `arrow`: how strong the arrow of the screen left reads, when it is not as the one entered has it (sunk under a finger). */
const expectStands = (read: Move, arrow = 1): void => {
  const said = JSON.stringify(read);
  expect(Math.min(...read.arrow), said).toBeGreaterThan(arrow - 0.02);
  expect(Math.max(...read.paper), said).toBeLessThanOrEqual(1);
  // the name crosses over: from the one left, through both, to the one entered, and never back
  expect(read.name[0], said).toBeCloseTo(0, 1);
  expect(read.name.at(-1), said).toBeCloseTo(1, 1);
  expect(read.name.filter((way) => way > 0.1 && way < 0.9).length, said).toBeGreaterThan(2);
  for (const [at, way] of read.name.entries())
    expect(way, said).toBeGreaterThanOrEqual((read.name[at - 1] ?? 0) - 0.02);
  // and what is under the head fades in as every new screen does
  expect(read.body[0], said).toBe(0);
  expect(read.body.at(-1), said).toBe(1);
  expect(read.body.filter((seen) => seen > 0 && seen < 1).length, said).toBeGreaterThan(5);
};

/** The settings and the growth, which has the way to them. */
const LINKS = `document.querySelector("main:not([aria-busy]) a[href^='/settings']") !== null`;

const openAt = async (path: string, width: number, height: number, ready = LINKS): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(
    path,
    width,
    height,
    `${ready} && document.querySelector("[data-arriving]") === null`,
    STOPS_FADES,
  );
  await untilTrue(tab, STILL);
  return tab;
};

describe("app.licenses.09: the head stands as one entered screen takes the place of another", () => {
  test.each([
    ["the licences", 390, 844, "/settings/licenses", m.settings_licenses()],
    ["a page whose body slides in", 390, 844, "/settings/export", m.backup_export_title()],
    ["the reports sent, in a dialog", 1280, 800, "/feedback-sent", m.feedback_sent_list()],
  ])(
    "app.licenses.09: from the settings to %s and back",
    async (_, width, height, path, name) => {
      const tab = await openAt("/settings", width, height);
      expectStands(await move(tab, `document.querySelector('main a[href="${path}"]')`, name));
      expectStands(await move(tab, BACK, m.settings_title()));
    },
    120_000,
  );

  test.each([
    [390, 844],
    [900, 800],
  ])(
    "app.licenses.09: a way back that is still sunk under the finger leaves the head standing (%i px)",
    async (width, height) => {
      const tab = await openAt("/settings", width, height);
      const door = `document.querySelector('main a[href="/settings/licenses"]')`;
      expectStands(await move(tab, door, m.settings_licenses()));
      await tab.holdActive("#root [data-slot=app-bar] [data-way-back]");
      expect(
        await tab.evaluate(`${BACK}.getBoundingClientRect().width < ${BACK}.offsetWidth`),
      ).toBe(true);
      const back = await move(tab, BACK, m.settings_title());
      expect(await tab.evaluate(FADES_WHOLE)).toBe(false);
      // whole in every frame: the sunk one of the picture left goes over into the one that is not
      expect(back.left).toBeGreaterThan(0.95);
      expectStands(back, back.left);
    },
    120_000,
  );

  test("app.licenses.09: with reduced motion the head stands too, and the body fades in 150ms", async () => {
    const tab = await openAt("/settings", 390, 844);
    await tab.media({ reduceMotion: true });
    const door = `document.querySelector('main a[href="/settings/licenses"]')`;
    expectStands(await move(tab, door, m.settings_licenses()));
    expect(
      await tab.evaluate<ReadonlyArray<readonly [string, number]>>(
        `window.__fades.map((each) => [each.effect.pseudoElement ?? "", each.effect.getTiming().duration])`,
      ),
    ).toEqual(
      expect.arrayContaining([
        ["", 150],
        ["::view-transition-old(root)", 100],
      ]),
    );
  }, 120_000);

  test("app.licenses.09: a screen with no way back in its head fades whole, as before", async () => {
    const tab = await openAt("/growth", 390, 844);
    const { arrow, body } = await move(
      tab,
      `document.querySelector('main a[href="/settings"]')`,
      m.settings_title(),
    );
    expect(arrow.at(-1)).toBeCloseTo(1, 1);
    expect(body[0]).toBe(0);
    expect(await tab.evaluate(FADES_WHOLE)).toBe(true);
  }, 120_000);

  test("app.licenses.09: from a to-do to the place of its day, both in the column that is the whole phone", async () => {
    const row = `document.querySelector("[data-slot=someday-rows] [data-opener]")`;
    const tab = await openAt("/someday", 384, 778, `${row} !== null`);
    // the list has no way back in its head
    const opened = await move(tab, row, m.common_tab_todo());
    expect(await tab.evaluate(FADES_WHOLE)).toBe(true);
    expect(opened.body[0]).toBe(0);
    const door = `[...document.querySelectorAll("#root button")].find((each) => each.textContent.trim() === ${JSON.stringify(m.someday_promote())})`;
    await untilTrue(tab, `${door} !== undefined && ${BACK} !== null && ${STILL}`);
    await tab.evaluate(SETTLED);
    expectStands(await move(tab, door, m.plan_sheet_title()));
  }, 120_000);

  test("app.licenses.09: a page whose head is in another place fades whole", async () => {
    // from 600px the settings' dialog hangs from the top and a page of its own stands in the middle
    const tab = await openAt("/settings", 1280, 800);
    const { body } = await move(
      tab,
      `document.querySelector('main a[href="/settings/export"]')`,
      m.backup_export_title(),
    );
    expect(await tab.evaluate(FADES_WHOLE)).toBe(true);
    expect(body[0]).toBe(0);
  }, 120_000);
});
