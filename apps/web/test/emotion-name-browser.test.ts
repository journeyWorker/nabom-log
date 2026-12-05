import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf } from "~/shared/lib/dates.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const NAME = "그럭저럭괜찮음";
const WORDS = ["그럭저럭", "괜찮음"];

async function expectWordLines(tab: Tab, element: string): Promise<void> {
  await untilTrue(tab, `(${element})?.textContent === ${JSON.stringify(NAME)}`);
  const seen = await tab.evaluate<{ lines: string[]; wordBreak: string }>(`(async () => {
    await document.fonts.ready;
    const text = ${element};
    const { display, width } = text.style;
    if (getComputedStyle(text).display === 'inline') text.style.display = 'inline-block';
    const range = document.createRange();
    text.style.width = 'max-content';
    const glyphs = [];
    const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      for (let i = 0; i < node.length; i++) glyphs.push([node, i]);
    }
    const box = ([node, i]) => {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      return range.getBoundingClientRect();
    };
    const widths = glyphs.map((glyph) => box(glyph).width);
    const prefix = widths.slice(0, 5).reduce((a, b) => a + b, 0);
    const whole = widths.reduce((a, b) => a + b, 0);
    // Five glyphs fit, but seven cannot. Neither the font nor its actual advance is assumed.
    text.style.width = ((prefix + whole) / 2) + 'px';
    const lines = new Map();
    for (const glyph of glyphs) {
      const [node, i] = glyph;
      const { top } = box(glyph);
      lines.set(top, (lines.get(top) ?? '') + node.textContent[i]);
    }
    Object.assign(text.style, { display, width });
    return { lines: [...lines.values()], wordBreak: getComputedStyle(text).wordBreak };
  })()`);
  expect(seen.lines).toEqual(WORDS);
  expect(seen.wordBreak).toBe("keep-all");
}

for (const width of [384, 411])
  test(`record.emotions.43: at ${width}px the long name wraps at its word boundary and the row stays level`, async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    const tab = await lab.open(width, 866);
    const origin = await tab.evaluate<string>("location.origin");
    const day = `${Number((await todayIn(tab)).slice(0, 4)) - 1}-12-31`;
    await tab.goto(`${origin}/day/${day}/review`);
    const label = JSON.stringify(m.record_face_option({ name: NAME, total: 17, n: 16 }));
    const radio = `document.querySelector('[role=radio][aria-label=${label}]')`;
    await expectWordLines(tab, `${radio}?.lastElementChild.lastElementChild`);
    const heights = await tab.evaluate<number[]>(`(() => {
      const card = ${radio};
      const row = [...card.parentElement.children].filter((each) => each.offsetTop === card.offsetTop);
      return row.map((each) => each.getBoundingClientRect().height);
    })()`);
    expect(heights).toHaveLength(4);
    expect(new Set(heights).size).toBe(1);

    await tab.evaluate(`${radio}.click()`);
    await expectWordLines(tab, "document.querySelector('p[aria-hidden].text-title > span')");

    await tab.goto(`${origin}/moods`);
    const editLabel = JSON.stringify(m.record_emotion_edit({ name: NAME }));
    await expectWordLines(tab, `document.querySelector('[aria-label=${editLabel}] .line-clamp-2')`);
  }, 120_000);

test("the month card wraps a long emotion name instead of truncating it", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  await lab.fresh();
  const tab = await lab.open();
  const day = await todayIn(tab);
  const origin = await tab.evaluate<string>("location.origin");
  await tab.evaluate(`(async () => {
    const response = await fetch('/v1/days/${day}/mood', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': '01936af8-a123-7abc-8def-000000000016' },
      body: JSON.stringify({ today: '${day}', emotionId: 'emo_00000000-0000-7000-8000-000000000016' }),
    });
    if (!response.ok) throw new Error(await response.text());
  })()`);
  await tab.goto(`${origin}/growth?m=${monthOf(day)}`);
  const face = JSON.stringify(NAME);
  const name = `document.querySelector('img[alt=${face}], [role=img][aria-label=${face}]')?.closest('li')?.children[1]`;
  await expectWordLines(tab, name);
  expect(await tab.evaluate(`getComputedStyle(${name}).textOverflow`)).toBe("clip");
}, 120_000);
