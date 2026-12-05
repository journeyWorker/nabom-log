import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const NAME = "그럭저럭괜찮음";

for (const width of [384, 411])
  test(`record.emotions.43: at ${width}px the long name wraps at its word boundary and the row stays level`, async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    const tab = await lab.open(width, 866);
    const day = `${Number((await todayIn(tab)).slice(0, 4)) - 1}-12-31`;
    await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
    const label = JSON.stringify(m.record_face_option({ name: NAME, total: 17, n: 16 }));
    const radio = `document.querySelector('[role=radio][aria-label=${label}]')`;
    await untilTrue(tab, `${radio} !== null`);
    const seen = await tab.evaluate<{ lines: string[]; heights: number[] }>(`(async () => {
      await document.fonts.ready;
      const card = ${radio};
      const text = card.lastElementChild.lastElementChild;
      const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const lines = new Map();
      for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const {top} = range.getBoundingClientRect();
          lines.set(top, (lines.get(top) ?? '') + node.textContent[i]);
        }
      }
      const row = [...card.parentElement.children].filter((each) => each.offsetTop === card.offsetTop);
      return { lines: [...lines.values()], heights: row.map((each) => each.getBoundingClientRect().height) };
    })()`);
    console.info(`${width}px`, JSON.stringify(seen));
    // whether it wraps at all depends on the font the machine has (a CI runner's fits it on one line); where it breaks
    // does not: never inside a word (`그럭저럭괜 / 찮음` was the bug)
    expect([[NAME], ["그럭저럭", "괜찮음"]]).toContainEqual(seen.lines);
    expect(seen.heights).toHaveLength(4);
    expect(new Set(seen.heights).size).toBe(1);
  }, 120_000);
