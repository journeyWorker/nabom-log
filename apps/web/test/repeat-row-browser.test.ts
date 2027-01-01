/**
 * The line under `매월 반복` that says why the row waits, frame by frame in a real Chrome over the mock server
 * (`support/day-lab.ts`): it comes with what the person changes and goes with it, and its tile takes and gives back the
 * room through the heights between (D40). jsdom has no layout: `day-side-dom.test.tsx` asks what the row says and does.
 */
import type { PlanItemState } from "@nabom/domain";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { seedState } from "../mocks/seed.ts";
import { openDayLab, type DayLab } from "./support/day-lab.ts";
import { FOLLOW, type Frame } from "./support/motion.ts";
import { holdPagesAt } from "./support/test-clock.ts";

const TODAY = "2026-12-22";
const NAME = "병원 가기";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const ROW = `document.querySelector(${JSON.stringify(`button[aria-label="${m.repeat_label()} ${m.repeat_off()}"]`)})`;
const HEIGHT = `${ROW}.parentElement.getBoundingClientRect().height`;
const TITLE = `document.querySelector(${JSON.stringify(`input[aria-label="${m.day_title_label()}"]`)})`;
/** The title written as a person's typing gives it to the field. */
const WRITE = (value: string): string =>
  `(() => { const input = ${TITLE}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event("input", { bubbles: true })); })()`;

/** How many frames stood between the two heights, at neither of them. */
const between = (frames: ReadonlyArray<Frame>, low: number, high: number): number =>
  frames.filter(({ v }) => (v[0] as number) > low + 1 && (v[0] as number) < high - 1).length;

test("app.day.24: the line that says why the repeat row waits takes its room and gives it back through the heights between", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  const id = newId("itm");
  const state = seedState(TODAY);
  state.items = [
    {
      id,
      title: NAME,
      category: "todo",
      placement: { kind: "date", on: TODAY },
      outcome: "open",
      chainRoot: id,
      chainRootOn: TODAY,
    } as PlanItemState,
  ];
  state.series = [];
  const release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
  try {
    const tab = await lab.openWhen(
      `/day/${TODAY}/items/${id}`,
      390,
      844,
      `${ROW} !== null && ${TITLE}?.value === ${JSON.stringify(NAME)}`,
      `if (sessionStorage.getItem('seeded') === null) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(state))}); }`,
    );
    const alone = await tab.evaluate<number>(HEIGHT);

    const come = await tab.evaluate<ReadonlyArray<Frame>>(
      FOLLOW(WRITE(`${NAME} 예약`), `[${HEIGHT}]`),
    );
    const said = come.at(-1)?.v[0] as number;
    // the line is there: a line of caption text is 16px or more
    expect(said).toBeGreaterThanOrEqual(alone + 16);
    expect(between(come, alone, said)).toBeGreaterThan(0);

    const gone = await tab.evaluate<ReadonlyArray<Frame>>(FOLLOW(WRITE(NAME), `[${HEIGHT}]`));
    expect(gone.at(-1)?.v[0]).toBeCloseTo(alone, 0);
    expect(between(gone, alone, said)).toBeGreaterThan(0);
  } finally {
    release();
  }
}, 120_000);
