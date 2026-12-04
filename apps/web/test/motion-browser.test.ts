/**
 * The motion of what is chosen and what is counted (D86), at each frame in a real browser: the tab bar's pill, the
 * `Segmented`'s `selected-mark` and the day's line of numbers, as the app draws them on its own style sheet
 * (`support/appbar-lab.ts`, the screens `tabs`, `segmented` and `summary`). A page asks for the places of what it follows
 * at every animation frame from the moment of a change; what the test reads is where things were, frame by frame.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, type AppBarLab } from "./support/appbar-lab.ts";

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

/** One frame: when (ms since the change), and a list of numbers the page reads. */
interface Frame {
  readonly at: number;
  readonly v: ReadonlyArray<number>;
}

/**
 * Runs `change` in the page, then reads `read` (an expression that gives an array of numbers) at the moment of the
 * change (before any frame is drawn for it) and at each frame for `span` ms. `during` is an optional second change made
 * `after` ms into it.
 */
const FOLLOW = (
  change: string,
  read: string,
  span = 500,
  during = "",
  after = 0,
): string => `(async () => {
  const read = () => (${read});
  const frames = [];
  const started = performance.now();
  ${change};
  // a press is drawn at the end of its event, in a microtask: the first reading is after it
  await Promise.resolve();
  await Promise.resolve();
  frames.push({ at: 0, v: read() });
  let again = ${during === "" ? "true" : "false"};
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      if (!again && at >= ${after}) { again = true; ${during}; }
      frames.push({ at, v: read() });
      if (at < ${span}) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  return frames;
})()`;

const near = (a: number, b: number, by = 0.6): boolean => Math.abs(a - b) <= by;

/** The first frame from which the values stay at their last ones (to `by`). */
const settledAt = (frames: ReadonlyArray<Frame>, index: number, by = 0.6): number => {
  const end = frames[frames.length - 1]?.v[index] ?? 0;
  let last = 0;
  for (const frame of frames) if (!near(frame.v[index] ?? 0, end, by)) last = frame.at;
  return last;
};

/** Where a link of the tabs is, by its text. */
const LINK = (name: string): string =>
  `[...document.querySelectorAll("nav a")].find((a) => a.textContent === "${name}")`;
const MARK = `document.querySelector("nav [data-slot=glide-mark]")`;

const PILL_COUNT = `document.querySelectorAll("nav [data-slot=glide-mark]:not([hidden])").length`;

/** A frame of the pill's glide: `own` is the glide's own time at that frame (0 before it is drawn, -1 once it has run out). */
interface GlideFrame extends Frame {
  readonly own: number;
}

/** What the pill's glide is (each transition on the pill right after the change), and its frames. */
interface Glided {
  readonly runs: ReadonlyArray<{
    readonly property: string;
    readonly duration: number;
    readonly easing: string;
  }>;
  readonly frames: ReadonlyArray<GlideFrame>;
}

/**
 * `FOLLOW` for the tabs' pill: runs `change`, then reads `read` at the moment of the change and at each frame until the
 * pill's glide (its CSS transition) has run out, a frame after it (5s at most). `late`: the page's main thread is held
 * that long before its first frame, as on a loaded runner whose frames come late (a transition starts at the first
 * frame the browser draws it in, so its 200ms start late too).
 */
const GLIDE = (change: string, read: string, late: number): string => `(async () => {
  const read = () => (${read});
  const own = () => ${MARK}.getAnimations()[0]?.currentTime ?? -1;
  const started = performance.now();
  ${change};
  await Promise.resolve();
  await Promise.resolve();
  const runs = ${MARK}.getAnimations().map((a) => ({ property: a.transitionProperty, duration: a.effect.getTiming().duration, easing: a.effect.getTiming().easing }));
  const frames = [{ at: 0, v: read(), own: own() }];
  const held = performance.now() + ${late};
  while (performance.now() < held);
  let ran = false;
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      const now = own();
      frames.push({ at, v: read(), own: now });
      if (now > 0) ran = true;
      if ((ran && now === -1) || at > 5000) done(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  return { runs, frames };
})()`;

/** As the page draws it, and on a runner whose first frame comes 300ms late. */
const LATE = [0, 300] as const;

describe("app.motion.01: the pill of the bar glides to the pressed tab in 200ms and nothing else moves", () => {
  test("app.motion.01: the pill's left goes from the day to the growth tab through the places between, and the names and the bar stay", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("tabs", 390);
      const { frames } = await tab.evaluate<Glided>(
        GLIDE(
          `${LINK("성장")}.click()`,
          `[${MARK}.getBoundingClientRect().left, ${LINK("하루")}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().width, document.querySelector("nav > div").getBoundingClientRect().top, document.querySelector("nav > div").getBoundingClientRect().height, ${LINK("성장")}.getBoundingClientRect().top, ${MARK}.getBoundingClientRect().width, ${MARK}.getBoundingClientRect().height]`,
          late,
        ),
      );
      const first = frames[0] as Frame;
      const last = frames[frames.length - 1] as Frame;
      const from = first.v[1] as number;
      const to = last.v[2] as number;
      // the first frame still shows it at the tab it left, and it ends at the tab pressed
      expect(near(first.v[0] as number, from)).toBe(true);
      expect(near(last.v[0] as number, to)).toBe(true);
      // it passes the places between, once, in one direction
      const lefts = frames.map((frame) => frame.v[0] as number);
      expect(lefts.some((left) => left > from + 5 && left < to - 5)).toBe(true);
      for (let i = 1; i < lefts.length; i += 1)
        expect(lefts[i] as number).toBeGreaterThanOrEqual((lefts[i - 1] as number) - 0.01);
      // 200ms: it is still on its way at 80ms and has stopped by 250ms
      const at = (ms: number): Frame => frames.find((frame) => frame.at >= ms) as Frame;
      expect((at(80).v[0] as number) < to - 5).toBe(true);
      expect(near(at(250).v[0] as number, to)).toBe(true);
      const done = settledAt(frames, 0);
      expect(done).toBeGreaterThan(120);
      expect(done).toBeLessThan(260);
      // the tabs' places and size, the bar and the pill's own size do not change at any frame
      for (const frame of frames) {
        expect(near(frame.v[1] as number, first.v[1] as number, 0.01)).toBe(true);
        expect(near(frame.v[2] as number, first.v[2] as number, 0.01)).toBe(true);
        expect(near(frame.v[3] as number, first.v[3] as number, 0.01)).toBe(true);
        expect(near(frame.v[4] as number, first.v[4] as number, 0.01)).toBe(true);
        expect(near(frame.v[5] as number, first.v[5] as number, 0.01)).toBe(true);
        expect(near(frame.v[6] as number, first.v[6] as number, 0.01)).toBe(true);
        expect(near(frame.v[7] as number, first.v[7] as number, 0.5)).toBe(true);
        expect(near(frame.v[8] as number, first.v[8] as number, 0.5)).toBe(true);
      }
    }
  }, 60_000);
});

describe("app.motion.02: a tab pressed while the pill is on its way takes it on from where it is", () => {
  test("app.motion.02: the pill does not go back to where it began, and there is one", async () => {
    const tab = await needLab().open("tabs", 390);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${LINK("성장")}.click()`,
        `[${MARK}.getBoundingClientRect().left, ${PILL_COUNT}, ${LINK("사진첩")}.getBoundingClientRect().left]`,
        500,
        `${LINK("사진첩")}.click()`,
        80,
      ),
    );
    const lefts = frames.map((frame) => frame.v[0] as number);
    const album = (frames[0] as Frame).v[2] as number;
    const start = lefts[0] as number;
    // no frame is a jump: the biggest step of one frame is far under the distance between two tabs
    let biggest = 0;
    for (let i = 1; i < lefts.length; i += 1)
      biggest = Math.max(biggest, Math.abs((lefts[i] as number) - (lefts[i - 1] as number)));
    expect(biggest).toBeLessThan(45);
    // it never goes back toward where it started, and it ends at the tab pressed last
    for (let i = 1; i < lefts.length; i += 1)
      expect(lefts[i] as number).toBeGreaterThanOrEqual((lefts[i - 1] as number) - 0.01);
    expect(lefts.every((left) => left >= start - 0.01)).toBe(true);
    expect(near(lefts[lefts.length - 1] as number, album)).toBe(true);
    for (const frame of frames) expect(frame.v[1]).toBe(1);
  }, 60_000);
});

describe("app.design.71: a tab pressed again on the pill's way leaves one pill, and with reduced motion the pill stands at once", () => {
  /** The pill's left, how many pills are drawn, and what must not move: the names of the tabs and the bar. */
  const READ = `[${MARK}.getBoundingClientRect().left, ${PILL_COUNT}, ${LINK("하루")}.getBoundingClientRect().left, ${LINK("사진첩")}.getBoundingClientRect().left, document.querySelector("nav > div").getBoundingClientRect().top]`;

  test("app.design.71: 성장 then 사진첩 80ms later: one pill at every frame, it ends on 사진첩, and the names and the bar stay", async () => {
    const tab = await needLab().open("tabs", 412);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(`${LINK("성장")}.click()`, READ, 500, `${LINK("사진첩")}.click()`, 80),
    );
    const first = frames[0] as Frame;
    for (const frame of frames) {
      expect(frame.v[1]).toBe(1);
      expect(near(frame.v[2] as number, first.v[2] as number, 0.01)).toBe(true);
      expect(near(frame.v[3] as number, first.v[3] as number, 0.01)).toBe(true);
      expect(near(frame.v[4] as number, first.v[4] as number, 0.01)).toBe(true);
    }
    expect(near((frames[frames.length - 1] as Frame).v[0] as number, first.v[3] as number)).toBe(
      true,
    );
  }, 60_000);

  test("app.design.71: with reduced motion the pill is on 성장 at the first frame after the press, passing no place between", async () => {
    const tab = await needLab().open("tabs", 412, true);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${LINK("성장")}.click()`,
        `[${MARK}.getBoundingClientRect().left, ${PILL_COUNT}, ${LINK("성장")}.getBoundingClientRect().left]`,
        300,
      ),
    );
    const to = (frames[0] as Frame).v[2] as number;
    // every frame drawn after the press has the pill on the new tab: there is no frame of it on its way
    for (const frame of frames.slice(1)) {
      expect(near(frame.v[0] as number, to)).toBe(true);
      expect(frame.v[1]).toBe(1);
    }
  }, 60_000);
});

describe("app.motion.03: the pill of the side navigation glides down and up the same way", () => {
  test("app.motion.03: the pill's top goes from the day to the growth tab through the places between, and its left stays", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("tabs", 1280);
      await tab.evaluate("window.setWide(true)");
      await tab.evaluate(
        `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`,
      );
      const { frames } = await tab.evaluate<Glided>(
        GLIDE(
          `${LINK("성장")}.click()`,
          `[${MARK}.getBoundingClientRect().top, ${MARK}.getBoundingClientRect().left, ${LINK("하루")}.getBoundingClientRect().top, ${LINK("성장")}.getBoundingClientRect().top]`,
          late,
        ),
      );
      const first = frames[0] as Frame;
      const last = frames[frames.length - 1] as Frame;
      const from = first.v[2] as number;
      const to = first.v[3] as number;
      expect(near(first.v[0] as number, from)).toBe(true);
      expect(near(last.v[0] as number, to)).toBe(true);
      expect(
        frames.some(
          (frame) => (frame.v[0] as number) > from + 5 && (frame.v[0] as number) < to - 5,
        ),
      ).toBe(true);
      const done = settledAt(frames, 0);
      expect(done).toBeGreaterThan(120);
      expect(done).toBeLessThan(260);
      for (const frame of frames)
        expect(near(frame.v[1] as number, first.v[1] as number, 0.01)).toBe(true);
    }
  }, 60_000);
});

describe("app.motion.04: the pill does not glide when it is drawn, when the navigation changes form or when the gear comes and goes", () => {
  test("app.motion.04: it stands at the lit tab from the first frame, and at the form that replaces the other", async () => {
    const tab = await needLab().open("tabs", 1280);
    // drawn: it is at the lit tab in the first frame, and does not move
    const drawn = await tab.evaluate<ReadonlyArray<Frame>>(
      `(async () => { const out = []; const started = performance.now(); await new Promise((done) => { const frame = () => { const mark = ${MARK}; const link = ${LINK("하루")}; out.push({ at: performance.now() - started, v: [mark === null || mark.hidden ? -1 : mark.getBoundingClientRect().left, link.getBoundingClientRect().left] }); if (performance.now() - started < 300) requestAnimationFrame(frame); else done(); }; frame(); }); return out; })()`,
    );
    for (const frame of drawn)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
    // the bar is replaced by the side navigation: the new pill is at its tab at the first frame and stays
    const swapped = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setWide(true)",
        `[${MARK}.hidden ? -1 : ${MARK}.getBoundingClientRect().top, ${LINK("하루")}.getBoundingClientRect().top]`,
        400,
      ),
    );
    for (const frame of swapped)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
  }, 60_000);

  test("app.motion.04: the gear takes the pill away without a move, and gives it back at the lit tab", async () => {
    const tab = await needLab().open("tabs", 1280);
    await tab.evaluate("window.setWide(true)");
    await tab.evaluate(
      `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`,
    );
    const away = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW("window.setGear(true)", `[${MARK}.hidden ? 1 : 0]`, 300),
    );
    for (const frame of away) expect(frame.v[0]).toBe(1);
    const back = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setGear(false)",
        `[${MARK}.hidden ? -1 : ${MARK}.getBoundingClientRect().top, ${LINK("하루")}.getBoundingClientRect().top]`,
        300,
      ),
    );
    for (const frame of back)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
  }, 60_000);
});

/** The chosen mark and the radios of the `segmented` screen. */
const RADIO = (name: string): string =>
  `[...document.querySelectorAll("[role=radio]")].find((r) => r.textContent === "${name}")`;
const SEG_MARK = `document.querySelector("[role=radiogroup] [data-slot=glide-mark]")`;

describe("app.motion.05: the selected-mark of a group glides to the chosen one and follows its width", () => {
  test("app.motion.05: the mark's left and width go to the third one through the places between, and the others do not move", async () => {
    const tab = await needLab().open("segmented", 390);
    await tab.evaluate("window.setLong(true)");
    await tab.evaluate(
      `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`,
    );
    const widths = await tab.evaluate<ReadonlyArray<number>>(
      `[...document.querySelectorAll("[role=radio]")].map((r) => r.getBoundingClientRect().width)`,
    );
    // the second one is wider than the others: the widths are not all one
    expect((widths[1] as number) > (widths[0] as number) + 20).toBe(true);
    // from the first one to the second (the wider): the width follows
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${RADIO("하나")}.click(); ${RADIO("Supercalifragilisticexpialidocious")}.click()`,
        `[${SEG_MARK}.getBoundingClientRect().left, ${SEG_MARK}.getBoundingClientRect().width, ${RADIO("하나")}.getBoundingClientRect().left, ${RADIO("Supercalifragilisticexpialidocious")}.getBoundingClientRect().left, ${RADIO("Supercalifragilisticexpialidocious")}.getBoundingClientRect().width, document.querySelector("[data-above]").getBoundingClientRect().top, document.querySelector("[data-below]").getBoundingClientRect().top, ${SEG_MARK}.getBoundingClientRect().height, ${RADIO("셋")}.getBoundingClientRect().left]`,
      ),
    );
    const first = frames[0] as Frame;
    const last = frames[frames.length - 1] as Frame;
    expect(near(first.v[0] as number, first.v[2] as number)).toBe(true);
    expect(near(first.v[1] as number, widths[0] as number)).toBe(true);
    expect(near(last.v[0] as number, last.v[3] as number)).toBe(true);
    expect(near(last.v[1] as number, last.v[4] as number)).toBe(true);
    // in between, the mark is between the two places and between the two widths
    const mid = frames.find((frame) => frame.at > 70) as Frame;
    expect((mid.v[0] as number) > (first.v[0] as number) + 3).toBe(true);
    expect(
      (mid.v[0] as number) < (last.v[0] as number) - 0.01 ||
        near(mid.v[0] as number, last.v[0] as number),
    ).toBe(true);
    expect(
      (mid.v[1] as number) >= (first.v[1] as number) - 0.5 &&
        (mid.v[1] as number) <= (last.v[1] as number) + 0.5,
    ).toBe(true);
    const done = settledAt(frames, 0);
    expect(done).toBeGreaterThan(100);
    expect(done).toBeLessThan(260);
    // the choices and the lines around the group do not move, and the mark keeps its height
    for (const frame of frames) {
      for (const index of [2, 3, 4, 5, 6, 7, 8])
        expect(near(frame.v[index] as number, first.v[index] as number, 0.01)).toBe(true);
    }
  }, 60_000);
});

describe("app.motion.06: the first choice stands in place, and a group that is faded away does not glide", () => {
  test("app.motion.06: nothing chosen shows no mark; the first choice is at its place in the first frame", async () => {
    const tab = await needLab().open("segmented", 390);
    await tab.evaluate("window.setSegment(null)");
    await tab.evaluate(
      `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`,
    );
    expect(await tab.evaluate<boolean>(`${SEG_MARK}.hidden`)).toBe(true);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${RADIO("셋")}.click()`,
        `[${SEG_MARK}.hidden ? -1 : ${SEG_MARK}.getBoundingClientRect().left, ${RADIO("셋")}.getBoundingClientRect().left]`,
        400,
      ),
    );
    for (const frame of frames)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
  }, 60_000);

  test("app.motion.06: the group that is switched off with a new value stands faded at the new one", async () => {
    const tab = await needLab().open("segmented", 390);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `window.setDisabled(true); window.setSegment("c")`,
        `[${SEG_MARK}.hidden ? -1 : ${SEG_MARK}.getBoundingClientRect().left, ${RADIO("셋")}.getBoundingClientRect().left, Number(getComputedStyle(document.querySelector("[role=radiogroup]")).opacity)]`,
        400,
      ),
    );
    for (const frame of frames) {
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
      expect(near(frame.v[2] as number, 0.5, 0.01)).toBe(true);
    }
  }, 60_000);
});

/** The numbers of the `summary` screen. */
const ROLLS = `[...document.querySelectorAll("[data-line] [data-slot=roll]")]`;
const SENTENCE = `document.querySelector("[data-line] .sr-only").textContent`;
const LINE_BOX = `[document.querySelector("[data-line]").getBoundingClientRect().height, document.querySelector("[data-weather]").getBoundingClientRect().top, document.querySelector("[data-below]").getBoundingClientRect().top]`;
/** A change that is not a person's is drawn again whole: two frames are all it needs to be on the page. */
const SETTLE = `new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`;

/** How many numbers a roll holds (the one that is going and the one that came), and the translate and the opacity of the one that came. */
const ROLL_STATE = (index: number): string =>
  `(() => { const cell = ${ROLLS}[${index}]; const now = cell.querySelector("[data-slot=roll-now]"); return [cell.children.length, new DOMMatrixReadOnly(getComputedStyle(now).transform).m42, Number(getComputedStyle(now).opacity)]; })()`;
/** When the roll began (its leaving's `startTime`, -1 before it has one) and the clock now: a Web Animation starts when the browser first draws it, so on a runner whose frames come late the 200ms starts late too. */
const ROLL_CLOCK = `[document.getAnimations().find((a) => a.effect?.getTiming().fill === "forwards" && a.effect.target?.closest?.("[data-slot=roll]") != null)?.startTime ?? -1, performance.now()]`;

describe("app.motion.07: the number that changed rolls, and only that one", () => {
  test("app.motion.07: done 3 to 4 comes up from below and 4 to 3 comes down from above, in 200ms, and the line holds still", async () => {
    const tab = await needLab().open("summary", 390);
    const up = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 4, done: 4, postponed: 0, bonus: 0 }, true)",
        `[...${ROLL_STATE(1)}, ...${ROLL_STATE(0)}, ...${LINE_BOX}, ...${ROLL_CLOCK}]`,
      ),
    );
    const first = up[0] as Frame;
    // done: the old and the new number are both there at the first frame; the new one starts under its place and clear of it
    expect(first.v[0]).toBe(2);
    expect((first.v[1] as number) > 3).toBe(true);
    expect((first.v[2] as number) < 0.2).toBe(true);
    // the total did not change: one number, no move
    for (const frame of up) {
      expect(frame.v[3]).toBe(1);
      expect(near(frame.v[4] as number, 0, 0.01)).toBe(true);
      expect(near(frame.v[5] as number, 1, 0.01)).toBe(true);
    }
    // the roll was set at the change (above: both numbers and the new one under its place before any frame); its 200ms
    // run from when the browser first draws it, which a loaded runner may put a few frames later
    const start = up.find((frame) => (frame.v[9] as number) >= 0)?.v[9] as number;
    const since = (frame: Frame): number => (frame.v[10] as number) - start;
    // it has come to rest by 250ms of it, with one number and none of the old
    const at250 = up.find((frame) => since(frame) >= 250) as Frame;
    expect(at250.v[0]).toBe(1);
    expect(near(at250.v[1] as number, 0, 0.01)).toBe(true);
    expect(near(at250.v[2] as number, 1, 0.01)).toBe(true);
    // it is under way at 80ms of it (not a jump) and the line, the weather line and what is below do not move at any frame
    const at80 = up.find((frame) => since(frame) >= 80) as Frame;
    expect((at80.v[1] as number) > 0.5 && (at80.v[1] as number) < (first.v[1] as number)).toBe(
      true,
    );
    for (const frame of up)
      for (const index of [6, 7, 8])
        expect(near(frame.v[index] as number, first.v[index] as number, 0.01)).toBe(true);
    // a reader is told the one new sentence, from the first frame
    expect(await tab.evaluate<string>(SENTENCE)).toBe("계획한 일 4개 중 4개 해냄");
    // the other way: 4 to 3 comes down from above (the new one starts over its place)
    const down = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 4, done: 3, postponed: 0, bonus: 0 }, true)",
        `[...${ROLL_STATE(1)}]`,
      ),
    );
    expect(((down[0] as Frame).v[1] as number) < -3).toBe(true);
    expect(await tab.evaluate<string>(SENTENCE)).toBe("계획한 일 4개 중 3개 해냄");
    // the roll is a Web Animation of transform and opacity (the compositor plays it), not a script that sets styles each frame
    const planned = await tab.evaluate<number>(
      `(async () => { window.setSummary({ total: 4, done: 4, postponed: 0, bonus: 0 }, true); await Promise.resolve(); return document.getAnimations().filter((a) => a.effect?.target?.closest?.("[data-slot=roll]") != null && a.effect.getKeyframes().some((k) => "transform" in k && "opacity" in k)).length; })()`,
    );
    expect(planned).toBe(2);
  }, 60_000);
});

describe("app.motion.08: a number changed again on its way goes on from where it is", () => {
  test("app.motion.08: two changes 80ms apart leave one number, the last one, and no jump", async () => {
    const tab = await needLab().open("summary", 390);
    await tab.evaluate("window.setSummary({ total: 6, done: 3, postponed: 0, bonus: 0 }, false)");
    await tab.evaluate(SETTLE);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 6, done: 4, postponed: 0, bonus: 0 }, true)",
        `[...${ROLL_STATE(1)}]`,
        600,
        "window.setSummary({ total: 6, done: 5, postponed: 0, bonus: 0 }, true)",
        80,
      ),
    );
    const last = frames[frames.length - 1] as Frame;
    expect(last.v[0]).toBe(1);
    expect(near(last.v[1] as number, 0, 0.01)).toBe(true);
    const cell = await tab.evaluate<string>(`${ROLLS}[1].textContent`);
    expect(cell).toBe("5");
    expect(await tab.evaluate<string>(SENTENCE)).toBe("계획한 일 6개 중 5개 해냄");
  }, 60_000);
});

/** The left of the text piece that is `text`. */
const PIECE = (text: string): string =>
  `[...document.querySelectorAll("[data-line] span")].find((s) => s.textContent === ${JSON.stringify(text)} && s.children.length === 0)`;
const PART = (index: number): string =>
  `document.querySelector("[data-line] [aria-hidden] > span:nth-of-type(${index})")`;

describe("app.motion.09: a part that comes is clear in 200ms, one that goes is thin in 150ms, and the ones after it are carried", () => {
  test("app.motion.09: 미룸 comes, the bonus part after it makes room, and when 미룸 goes the bonus part takes the room back", async () => {
    const tab = await needLab().open("summary", 390);
    await tab.evaluate("window.setSummary({ total: 4, done: 3, postponed: 0, bonus: 1 }, false)");
    await tab.evaluate(SETTLE);
    const bonusLeft = `${PIECE("보너스 스티커 ")}.getBoundingClientRect().left`;
    const comes = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 4, done: 3, postponed: 1, bonus: 1 }, true)",
        `[Number(getComputedStyle(${PART(2)}).opacity), ${bonusLeft}, ${LINE_BOX.slice(1, -1)}]`,
      ),
    );
    const first = comes[0] as Frame;
    const last = comes[comes.length - 1] as Frame;
    expect((first.v[0] as number) < 0.2).toBe(true);
    expect(near(last.v[0] as number, 1, 0.01)).toBe(true);
    // it is not clear yet at 60ms and is by 250ms
    expect(((comes.find((frame) => frame.at >= 60) as Frame).v[0] as number) < 0.9).toBe(true);
    expect(near((comes.find((frame) => frame.at >= 250) as Frame).v[0] as number, 1, 0.01)).toBe(
      true,
    );
    // the bonus part is carried to the right, not put there: it passes the places between
    expect((last.v[1] as number) - (first.v[1] as number) > 20).toBe(true);
    expect(
      comes.some(
        (frame) =>
          (frame.v[1] as number) > (first.v[1] as number) + 3 &&
          (frame.v[1] as number) < (last.v[1] as number) - 3,
      ),
    ).toBe(true);
    expect(settledAt(comes, 1)).toBeLessThan(260);
    for (const frame of comes)
      for (const index of [2, 3, 4])
        expect(near(frame.v[index] as number, first.v[index] as number, 0.01)).toBe(true);
    // it goes: thinned out by 150ms and out of the line by 250ms; the bonus part is carried back in the same length
    const goes = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 4, done: 3, postponed: 0, bonus: 1 }, true)",
        `[document.querySelectorAll("[data-line] [aria-hidden] > span").length, ${bonusLeft}, ${LINE_BOX.slice(1, -1)}]`,
      ),
    );
    const g0 = goes[0] as Frame;
    const gEnd = goes[goes.length - 1] as Frame;
    expect(g0.v[0]).toBe(3);
    expect(gEnd.v[0]).toBe(2);
    expect((g0.v[1] as number) - (gEnd.v[1] as number) > 20).toBe(true);
    expect(settledAt(goes, 1)).toBeLessThan(220);
    expect(settledAt(goes, 1)).toBeGreaterThan(80);
    for (const frame of goes)
      for (const index of [2, 3, 4])
        expect(near(frame.v[index] as number, g0.v[index] as number, 0.01)).toBe(true);
  }, 60_000);
});

describe("app.motion.10: when a number gets a digit more, the words after it are carried", () => {
  test("app.motion.10: 9 to 10 rolls as one piece and the words after it move right over 200ms", async () => {
    const tab = await needLab().open("summary", 390);
    await tab.evaluate("window.setSummary({ total: 12, done: 9, postponed: 0, bonus: 0 }, false)");
    await tab.evaluate(SETTLE);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 12, done: 10, postponed: 0, bonus: 0 }, true)",
        `[${PIECE("개 해냄")}.getBoundingClientRect().left, ${ROLL_STATE(1)}[0]]`,
      ),
    );
    const first = frames[0] as Frame;
    const last = frames[frames.length - 1] as Frame;
    expect(first.v[1]).toBe(2);
    expect(last.v[1]).toBe(1);
    expect((last.v[0] as number) - (first.v[0] as number) > 3).toBe(true);
    expect(
      frames.some(
        (frame) =>
          (frame.v[0] as number) > (first.v[0] as number) + 1 &&
          (frame.v[0] as number) < (last.v[0] as number) - 1,
      ),
    ).toBe(true);
    expect(settledAt(frames, 0)).toBeLessThan(260);
    expect(await tab.evaluate<string>(`${ROLLS}[1].textContent`)).toBe("10");
  }, 60_000);
});

describe("app.motion.11: what the person did not do is drawn at once", () => {
  test("app.motion.11: a change with no write, a change after a write that is spent, and another day show one number at the first frame", async () => {
    const tab = await needLab().open("summary", 390);
    const once = async (change: string): Promise<void> => {
      const frames = await tab.evaluate<ReadonlyArray<Frame>>(
        FOLLOW(change, `[...${ROLL_STATE(1)}, ...${ROLL_STATE(0)}, ${LINE_BOX.slice(1, -1)}]`, 120),
      );
      for (const frame of frames) {
        expect(frame.v[0]).toBe(1);
        expect(near(frame.v[1] as number, 0, 0.01)).toBe(true);
        expect(frame.v[3]).toBe(1);
      }
    };
    // a read that came late, another device's value
    await once("window.setSummary({ total: 5, done: 2, postponed: 1, bonus: 0 }, false)");
    // a write moves its change, and the value that is given back after it does not
    const moved = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 5, done: 3, postponed: 1, bonus: 0 }, true)",
        `[...${ROLL_STATE(1)}]`,
        300,
      ),
    );
    expect((moved[0] as Frame).v[0]).toBe(2);
    await once("window.setSummary({ total: 5, done: 2, postponed: 1, bonus: 0 }, false)");
    // another day
    await once(
      "window.setDate('2026-12-01'); window.setSummary({ total: 2, done: 0, postponed: 0, bonus: 1 }, false)",
    );
  }, 60_000);
});

describe("app.motion.13: with reduced motion the marks stand at the new place in the next frame and the numbers change at once", () => {
  test("app.motion.13: the pill, the mark and the numbers have no middle value", async () => {
    const tabs = await needLab().open("tabs", 390, true);
    const pill = await tabs.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${LINK("성장")}.click()`,
        `[${MARK}.getBoundingClientRect().left, ${LINK("성장")}.getBoundingClientRect().left]`,
        300,
      ),
    );
    for (const frame of pill)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
    const group = await needLab().open("segmented", 390, true);
    const mark = await group.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        `${RADIO("셋")}.click()`,
        `[${SEG_MARK}.getBoundingClientRect().left, ${RADIO("셋")}.getBoundingClientRect().left]`,
        300,
      ),
    );
    for (const frame of mark)
      expect(near(frame.v[0] as number, frame.v[1] as number, 0.01)).toBe(true);
    const line = await needLab().open("summary", 390, true);
    const numbers = await line.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(
        "window.setSummary({ total: 4, done: 4, postponed: 1, bonus: 0 }, true)",
        `[...${ROLL_STATE(1)}, document.querySelectorAll("[data-line] [aria-hidden] > span").length]`,
        300,
      ),
    );
    for (const frame of numbers) {
      expect(frame.v[0]).toBe(1);
      expect(frame.v[3]).toBe(2);
      expect(near(frame.v[2] as number, 1, 0.01)).toBe(true);
    }
  }, 60_000);
});
