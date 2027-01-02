/**
 * The choice of how the day is shown (`목록`, `시간표`, D100) in a real browser: what jsdom cannot say, since it has no
 * layout. A change of the view changes the body alone: the head, the week and the date line stay where they are in
 * every frame, and the mark of the choice glides to the one pressed.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.fresh();
});
afterAll(async () => {
  await lab?.quit();
});

interface Frame {
  readonly at: number;
  /** How long the mark's glide has run, by the glide's own start; null before it is seen to run. */
  readonly ran: number | null;
  /** The tops of the head, the week's strip, the date and the choice; the left of the mark; the two choices' lefts. */
  readonly v: ReadonlyArray<number>;
}

const RADIO = (name: string): string =>
  `[...document.querySelectorAll("[role=radiogroup] [role=radio]")].find((r) => r.textContent === "${name}")`;
const MARK = `document.querySelector("[role=radiogroup] [data-slot=glide-mark]")`;
const READ = `[
  document.querySelector("main [data-slot=app-bar]").getBoundingClientRect().top,
  document.querySelector("main [role=group]").getBoundingClientRect().top,
  document.querySelector("main h2").getBoundingClientRect().top,
  document.querySelector("[role=radiogroup]").getBoundingClientRect().top,
  ${MARK}.getBoundingClientRect().left,
  ${RADIO("목록")}.getBoundingClientRect().left,
  ${RADIO("시간표")}.getBoundingClientRect().left,
]`;
/** Resolves once what `READ` reads has not changed for 20 frames: the page has come to rest (the weather, the routines, the install guide). */
const STILL = `new Promise((done) => { let last = ""; let still = 0; const look = () => { const now = JSON.stringify(${READ}); still = now === last ? still + 1 : 0; last = now; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`;

/**
 * Presses the choice `name` and reads `READ` at each frame until 400ms after the mark's glide began: a slow runner can
 * begin it late after the press. One that never begins is given five seconds.
 */
const follow = (name: string): string =>
  `new Promise((done) => { const frames = []; const start = performance.now(); let began = null; ${RADIO(name)}.click(); const look = () => { const now = performance.now(); began ??= ${MARK}.getAnimations()[0]?.startTime ?? null; frames.push({ at: now - start, ran: began === null ? null : now - began, v: ${READ} }); if (began === null ? now - start < 5000 : now - began < 400) requestAnimationFrame(look); else done(frames); }; requestAnimationFrame(look); })`;

const near = (a: number, b: number, by = 0.5): boolean => Math.abs(a - b) <= by;

describe("schedule.day-list.08: 보기를 바꿀 때 머리와 주간 띠와 날짜 줄은 한 픽셀도 밀리지 않고 본문만 바뀌며 고른 표시는 옆 칸으로 미끄러진다", () => {
  test("schedule.day-list.08: 보기를 바꿀 때 머리와 주간 띠와 날짜 줄은 한 픽셀도 밀리지 않고 본문만 바뀌며 고른 표시는 옆 칸으로 미끄러진다", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // a device that never chose: the day opens as its list
    const tab = await lab.openWhen(
      "/day",
      412,
      915,
      "document.querySelectorAll('[data-slot=list-rows] > *').length >= 3 && document.querySelector('[role=radiogroup]') !== null",
    );
    await tab.evaluate(STILL);
    const before = await tab.evaluate<ReadonlyArray<number>>(READ);
    expect(
      await tab.evaluate<boolean>("document.querySelector('[data-slot=time-axis]') === null"),
    ).toBe(true);

    const toTimetable = await tab.evaluate<ReadonlyArray<Frame>>(follow("시간표"));
    await untilTrue(tab, "document.querySelector('[data-slot=time-axis]') !== null");
    expect(
      await tab.evaluate<boolean>("document.querySelector('[data-slot=day-list]') === null"),
    ).toBe(true);
    // the head, the week and the date line stand where they stood, in every frame
    for (const frame of toTimetable)
      for (const index of [0, 1, 2, 3])
        expect(near(frame.v[index] as number, before[index] as number), JSON.stringify(frame)).toBe(
          true,
        );
    // the mark goes from the first choice to the second through the places between, in about 200ms
    const first = toTimetable[0] as Frame;
    const last = toTimetable[toTimetable.length - 1] as Frame;
    expect(near(last.v[4] as number, last.v[6] as number, 1)).toBe(true);
    const between = toTimetable.filter(
      (frame) =>
        (frame.v[4] as number) > (first.v[5] as number) + 2 &&
        (frame.v[4] as number) < (last.v[6] as number) - 2,
    );
    expect(between.length).toBeGreaterThan(2);
    const settled = toTimetable.find((frame) =>
      near(frame.v[4] as number, last.v[6] as number, 0.5),
    );
    expect(settled?.ran ?? 0).toBeGreaterThan(100);
    expect(settled?.ran ?? 999).toBeLessThan(300);

    // and back: the list again, the line still where it was
    const toList = await tab.evaluate<ReadonlyArray<Frame>>(follow("목록"));
    await untilTrue(tab, "document.querySelectorAll('[data-slot=list-rows] > *').length >= 3");
    for (const frame of toList)
      for (const index of [0, 1, 2, 3])
        expect(near(frame.v[index] as number, before[index] as number), JSON.stringify(frame)).toBe(
          true,
        );
  }, 180_000);
});

/** The pill of what was done of the day: its whole sentence, whether its text is cut, and the boxes of the date line around it. */
const DATE_LINE = `(() => {
  const pill = [...document.querySelectorAll("p")].find((p) => p.querySelector(".sr-only") !== null && /해냄/.test(p.textContent));
  const choice = document.querySelector("[role=radiogroup]").getBoundingClientRect();
  const weather = document.querySelector("[data-slot=weather]").parentElement.getBoundingClientRect();
  return {
    sentence: pill.querySelector(".sr-only").textContent,
    cut: pill.scrollWidth > pill.clientWidth + 0.5,
    pillBottom: pill.getBoundingClientRect().bottom,
    choice: { top: choice.top, bottom: choice.bottom, right: choice.right },
    weatherMiddle: weather.top + weather.height / 2,
    width: window.innerWidth,
  };
})()`;

describe("schedule.day-list.10: 384px 화면에서도 날짜 줄의 해낸 수는 미룸과 보너스 스티커까지 잘리지 않고 보기 고르기는 날씨 줄의 오른쪽 끝에 화면 안으로 선다", () => {
  test("schedule.day-list.10: 384px 화면에서도 날짜 줄의 해낸 수는 미룸과 보너스 스티커까지 잘리지 않고 보기 고르기는 날씨 줄의 오른쪽 끝에 화면 안으로 선다", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // the seeded today has plans done, one postponed and a bonus sticker: the longest the line says
    const tab = await lab.openWhen(
      "/day",
      384,
      854,
      "document.querySelectorAll('[data-slot=list-rows] > *').length >= 3 && document.querySelector('[role=radiogroup]') !== null",
    );
    await tab.evaluate(STILL);
    const line = await tab.evaluate<{
      sentence: string;
      cut: boolean;
      pillBottom: number;
      choice: { top: number; bottom: number; right: number };
      weatherMiddle: number;
      width: number;
    }>(DATE_LINE);
    expect(line.sentence).toMatch(/미룸 \d+ · 보너스 스티커 \d+$/);
    expect(line.cut, JSON.stringify(line)).toBe(false);
    // the choice is under the summary, beside the weather's line, inside the screen's margin
    expect(line.choice.top).toBeGreaterThanOrEqual(line.pillBottom);
    expect(line.choice.top < line.weatherMiddle && line.weatherMiddle < line.choice.bottom).toBe(
      true,
    );
    expect(line.choice.right).toBeLessThanOrEqual(line.width - 16 + 0.5);
  }, 180_000);
});
