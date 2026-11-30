/**
 * The parts of the redesign's third stage that move, in a real browser on the app's own style sheet
 * (`support/appbar-lab.ts`, the screen `stage3`): a row carried by its handle with a finger (Avara `draggable-card-list`),
 * the look back's step coming in from the side it is going (Avara `stepper`) and the pile of a day's photos (Avara
 * `memories-card`), with and without reduced motion. What is read is where things were, frame by frame.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, untilTrue, type AppBarLab } from "./support/appbar-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: AppBarLab | undefined;
beforeAll(async () => {
  lab = await openAppBarLab();
}, 60_000);
afterAll(async () => {
  await lab?.quit();
});

const needLab = (): AppBarLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

interface Box {
  readonly x: number;
  readonly y: number;
  readonly top: number;
}

/** The middle of the handle of the row named `name`, and the top of the row. */
const rowOf = (tab: Tab, name: string): Promise<Box> =>
  tab.evaluate<Box>(`(() => {
    const row = [...document.querySelectorAll("[data-slot=reorder-row]")].find((each) => each.textContent.includes(${JSON.stringify(name)}));
    const grip = row.firstElementChild.getBoundingClientRect();
    return { x: grip.left + grip.width / 2, y: grip.top + grip.height / 2, top: row.getBoundingClientRect().top };
  })()`);

const frame = (tab: Tab): Promise<unknown> =>
  tab.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");

describe("app.design.78: a row of a list the person orders is carried by its handle and let go two rows down", () => {
  test("app.design.78: it lifts, the rows it passes make room, and the order is given once, where it was let go", async () => {
    const tab = await needLab().open("stage3", 412);
    const first = await rowOf(tab, "운동");
    const second = await rowOf(tab, "독서");
    const third = await rowOf(tab, "물 마시기");
    const step = second.top - first.top;
    await tab.touch("touchStart", first.x, first.y);
    /* the finger goes down a little at a time, as a finger does, to the middle of the third row */
    for (let moved = 4; moved <= third.y - first.y + step / 4; moved += 6) {
      await tab.touch("touchMove", first.x, first.y + moved);
      await frame(tab);
    }
    await untilTrue(tab, "document.querySelector('[data-slot=reorder-row][data-lifted]') !== null");
    /* the rows it passed went up into the places it left */
    await untilTrue(
      tab,
      `[...document.querySelectorAll("[data-slot=reorder-row]")].find((each) => each.textContent.includes("독서")).getBoundingClientRect().top < ${second.top - step / 2}`,
    );
    expect(await tab.evaluate("window.order === undefined")).toBe(true);
    await tab.touch("touchEnd", first.x, third.y);
    await untilTrue(tab, "window.order !== undefined");
    expect(await tab.evaluate("window.order")).toEqual({
      ids: ["독서", "물 마시기", "운동", "일기"],
      times: 1,
    });
    await untilTrue(tab, "document.querySelector('[data-slot=reorder-row][data-lifted]') === null");
  }, 60_000);
});

/** Presses the button named `label` under the step, then reads the step's left edge and the buttons' at each frame for 300ms. */
const STEP = (label: string): string => `(async () => {
  const body = () => document.querySelector("[data-step-body]").getBoundingClientRect().left;
  const foot = () => document.querySelector("[data-step-foot]").getBoundingClientRect().top;
  const button = [...document.querySelectorAll("[data-step-foot] button")].find((each) => each.textContent === ${JSON.stringify(label)});
  const rest = { left: body(), foot: foot() };
  const frames = [];
  const started = performance.now();
  button.click();
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      frames.push({ at, left: body(), foot: foot() });
      if (at < 300) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  return { rest, frames };
})()`;

interface Steps {
  readonly rest: { readonly left: number; readonly foot: number };
  readonly frames: ReadonlyArray<{
    readonly at: number;
    readonly left: number;
    readonly foot: number;
  }>;
}

describe("app.design.80: 다음 brings the next step in from the right and 뒤로 the one before from the left", () => {
  test("app.design.80: in 200ms by 24px at most, while the dots and the buttons under it stand still", async () => {
    const tab = await needLab().open("stage3", 412);
    const on = await tab.evaluate<Steps>(STEP("다음"));
    const firstOn = on.frames[0];
    expect(firstOn).toBeDefined();
    expect((firstOn?.left ?? 0) - on.rest.left).toBeGreaterThan(8);
    expect((firstOn?.left ?? 0) - on.rest.left).toBeLessThanOrEqual(24);
    expect(
      on.frames.filter((each) => each.at > 240).every((each) => each.left === on.rest.left),
    ).toBe(true);
    expect(on.frames.every((each) => each.foot === on.rest.foot)).toBe(true);
    const back = await tab.evaluate<Steps>(STEP("뒤로"));
    expect((back.frames[0]?.left ?? 0) - back.rest.left).toBeLessThan(-8);
    expect(back.frames.every((each) => each.foot === back.rest.foot)).toBe(true);
  }, 60_000);
});

describe("app.design.83: with reduced motion a step is in its place at once and the pile never turns through an angle", () => {
  test("app.design.83: no frame of the step is off its place, and the cards behind the front one stand at ±6° from the first frame", async () => {
    const tab = await needLab().open("stage3", 412, true);
    const on = await tab.evaluate<Steps>(STEP("다음"));
    expect(on.frames.every((each) => each.left === on.rest.left)).toBe(true);
    const angles = await tab.evaluate<
      ReadonlyArray<number>
    >(`[...document.querySelectorAll("[data-slot=memories-stack] span[aria-hidden]")]
      .map((each) => getComputedStyle(each).transform)
      .filter((each) => each !== "none")
      .map((each) => { const [a, b] = each.slice(7, -1).split(",").map(Number); return Math.round(Math.atan2(b, a) * 180 / Math.PI); })`);
    expect([...angles].toSorted((a, b) => a - b)).toEqual([-6, 6]);
  }, 60_000);
});
