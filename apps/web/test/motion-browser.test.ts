/**
 * The motion of what is chosen and what is counted (D86), at each frame in a real browser: the `Segmented`'s
 * `selected-mark` and the day's line of numbers (the tab bar's pill: `motion-pill-browser`), as the app draws them on its
 * own style sheet (`support/appbar-lab.ts`, the screens `segmented` and `summary`). A page asks for the places of what it
 * follows at every animation frame from the moment of a change; what the test reads is where things were, frame by frame.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, type AppBarLab } from "./support/appbar-lab.ts";
import {
  FOLLOW,
  LATE,
  LINK,
  MARK,
  near,
  PLAY,
  settledAt,
  type Frame,
  type Played,
} from "./support/motion.ts";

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

/** The chosen mark and the radios of the `segmented` screen. */
const RADIO = (name: string): string =>
  `[...document.querySelectorAll("[role=radio]")].find((r) => r.textContent === "${name}")`;
const SEG_MARK = `document.querySelector("[role=radiogroup] [data-slot=glide-mark]")`;

describe("app.motion.05: the selected-mark of a group glides to the chosen one and follows its width", () => {
  test("app.motion.05: the mark's left and width go to the third one through the places between, and the others do not move", async () => {
    for (const late of LATE) {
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
      const { frames } = await tab.evaluate<Played>(
        PLAY(
          `${RADIO("하나")}.click(); ${RADIO("Supercalifragilisticexpialidocious")}.click()`,
          `[${SEG_MARK}.getBoundingClientRect().left, ${SEG_MARK}.getBoundingClientRect().width, ${RADIO("하나")}.getBoundingClientRect().left, ${RADIO("Supercalifragilisticexpialidocious")}.getBoundingClientRect().left, ${RADIO("Supercalifragilisticexpialidocious")}.getBoundingClientRect().width, document.querySelector("[data-above]").getBoundingClientRect().top, document.querySelector("[data-below]").getBoundingClientRect().top, ${SEG_MARK}.getBoundingClientRect().height, ${RADIO("셋")}.getBoundingClientRect().left]`,
          `${SEG_MARK}.getAnimations()`,
          late,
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
/** What plays on the line: every animation in it (a part coming clear or thinning out, a number rolling, a piece carried). */
const LINE_PLAYS = `document.querySelector("[data-line]").getAnimations({ subtree: true })`;

describe("app.motion.09: a part that comes is clear in 200ms, one that goes is thin in 150ms, and the ones after it are carried", () => {
  test("app.motion.09: 미룸 comes, the bonus part after it makes room, and when 미룸 goes the bonus part takes the room back", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("summary", 390);
      await tab.evaluate("window.setSummary({ total: 4, done: 3, postponed: 0, bonus: 1 }, false)");
      await tab.evaluate(SETTLE);
      const bonusLeft = `${PIECE("보너스 스티커 ")}.getBoundingClientRect().left`;
      const { frames: comes } = await tab.evaluate<Played>(
        PLAY(
          "window.setSummary({ total: 4, done: 3, postponed: 1, bonus: 1 }, true)",
          `[Number(getComputedStyle(${PART(2)}).opacity), ${bonusLeft}, ${LINE_BOX.slice(1, -1)}]`,
          LINE_PLAYS,
          late,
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
      const { frames: goes } = await tab.evaluate<Played>(
        PLAY(
          "window.setSummary({ total: 4, done: 3, postponed: 0, bonus: 1 }, true)",
          `[document.querySelectorAll("[data-line] [aria-hidden] > span").length, ${bonusLeft}, ${LINE_BOX.slice(1, -1)}]`,
          LINE_PLAYS,
          late,
        ),
      );
      await tab.evaluate(SETTLE);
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
    }
  }, 60_000);
});

describe("app.motion.10: when a number gets a digit more, the words after it are carried", () => {
  test("app.motion.10: 9 to 10 rolls as one piece and the words after it move right over 200ms", async () => {
    for (const late of LATE) {
      const tab = await needLab().open("summary", 390);
      await tab.evaluate(
        "window.setSummary({ total: 12, done: 9, postponed: 0, bonus: 0 }, false)",
      );
      await tab.evaluate(SETTLE);
      const { frames } = await tab.evaluate<Played>(
        PLAY(
          "window.setSummary({ total: 12, done: 10, postponed: 0, bonus: 0 }, true)",
          `[${PIECE("개 해냄")}.getBoundingClientRect().left, ${ROLL_STATE(1)}[0]]`,
          LINE_PLAYS,
          late,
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
    }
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
