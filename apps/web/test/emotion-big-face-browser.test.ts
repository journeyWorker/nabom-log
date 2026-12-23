/**
 * The big face of the look back's emotion step and the name under it, in a real Chrome over the mock server: what the
 * Android recordings of 2026-12-23 showed once the face before waited for the next picture, and the day's link that
 * leaves as the name does. Each order is made in the page, not left to how fast the runner draws.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openDayLab, type DayLab } from "./support/day-lab.ts";
import { openMoodStep, writing, type TileFrame } from "./support/mood-step.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const theLab = (): DayLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

/** A box of text as it is drawn: its left, top, width and height in px. */
type Box = readonly [number, number, number, number];

/**
 * The name under the big face before another emotion is pressed, and the same words as they leave: where they are drawn
 * and how high one line is. `write` keeps an emotion of the person's own, whose name is more than a line of its room
 * holds: its letters are set apart until it is, as how wide a name is drawn differs by the fonts of the machine.
 */
const nameLeaving = async (
  width: number,
  from: string,
  to: string,
  write?: (today: string) => string,
): Promise<{ before: Box; leaving: Box; line: number; room: number }> => {
  const tab = await openMoodStep(theLab(), "never", write);
  await tab.viewport(width, 844);
  return tab.evaluate(`(async () => {
    const { until, press, radios, frames } = window.tile;
    const place = (name) => radios().findIndex((radio) => radio.getAttribute("aria-label").includes(name));
    const name = document.querySelector(${JSON.stringify(`section[aria-label="${m.record_step_mood()}"] p`)});
    const box = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const { left, top, width, height } = range.getBoundingClientRect();
      return [left, top, width, height];
    };
    press(place(${JSON.stringify(from)}));
    await until(() => name.textContent === ${JSON.stringify(from)});
    await frames(3);
    const line = parseFloat(getComputedStyle(name).lineHeight);
    const room = name.clientWidth;
    const standing = () => box(name.querySelector("[data-fade-active]"));
    const fills = () => standing()[3] > line * 1.5 || standing()[2] > room;
    for (let apart = 1; ${String(write !== undefined)} && !fills() && apart <= 20; apart += 1)
      name.style.letterSpacing = apart + "px";
    await frames(3);
    const before = standing();
    /* the name's fades run at a hundredth of their speed: the leaving words are there however late a frame comes */
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      if (name.contains(this)) animation.playbackRate = 0.01;
      return animation;
    };
    press(place(${JSON.stringify(to)}));
    const gone = () => name.querySelector("[aria-hidden=true]");
    await until(() => gone() !== null);
    await frames(2);
    return { before, leaving: box(gone()), line, room };
  })()`);
};

/** Each of the four numbers of the two boxes is the same to a pixel. */
const expectSameBox = (leaving: Box, before: Box): void => {
  for (const [at, value] of leaving.entries()) expect(value).toBeCloseTo(before[at] ?? 0, 0);
};

describe("app.review.25: a busy phone starts the new face's fade after the face before would have gone", () => {
  test("app.review.25: at 390×844 the face before stays until the new one is seen, the tile never empty", async () => {
    const tab = await openMoodStep(theLab(), "never");
    const seen = await tab.evaluate<{
      late: number;
      frames: ReadonlyArray<TileFrame>;
    }>(`(async () => {
      const { read, until, press, others } = window.tile;
      const tile = document.querySelector("[data-slot=mood-tile]");
      /* a fade in within the tile starts a second late, as when the thread is held between the two fades */
      const animate = Element.prototype.animate;
      let late = 0;
      Element.prototype.animate = function (keyframes, options) {
        if (!tile.contains(this) || [keyframes.opacity].flat().at(-1) !== 1) return animate.call(this, keyframes, options);
        late += 1;
        return animate.call(this, keyframes, { ...options, delay: 1000, fill: "both" });
      };
      const before = read()[0][0];
      press(others()[0]);
      const frames = [];
      await until(() => {
        const faces = read();
        frames.push(faces);
        return faces.length === 1 && faces[0][0] !== before && faces[0][1] > 0.99;
      });
      return { late, frames };
    })()`);
    // the order was made: the new face's fade was held, and there were frames with it added and not yet seen
    expect(seen.late).toBeGreaterThan(0);
    expect(seen.frames.some((frame) => frame.length === 2 && frame[1]?.[1] === 0)).toBe(true);
    const empty = seen.frames.filter((frame) => frame.every(([, strength]) => strength < 0.1));
    expect(empty.slice(0, 6), "frames with no face to see").toEqual([]);
    expect(seen.frames.at(-1)).toHaveLength(1);
  }, 120_000);

  test("app.review.25: back to the face before the new one is seen, that face stays whole and alone", async () => {
    const tab = await openMoodStep(theLab(), "never");
    const seen = await tab.evaluate<{
      first: string;
      frames: ReadonlyArray<TileFrame>;
    }>(`(async () => {
      const { read, until, frames, press, others, checked } = window.tile;
      const tile = document.querySelector("[data-slot=mood-tile]");
      /* a fade in within the tile does not start while the test runs: the next face is never seen */
      const animate = Element.prototype.animate;
      let late = 0;
      Element.prototype.animate = function (keyframes, options) {
        if (!tile.contains(this) || [keyframes.opacity].flat().at(-1) !== 1) return animate.call(this, keyframes, options);
        late += 1;
        return animate.call(this, keyframes, { ...options, delay: 600000, fill: "both" });
      };
      const first = read()[0][0];
      const a = checked();
      press(others()[0]);
      /* its picture is there and it has taken the place, unseen */
      await until(() => late > 0);
      await frames(2);
      press(a);
      const after = [];
      await until(() => {
        const faces = read();
        after.push(faces);
        return faces.length === 1 && after.length > 5;
      });
      return { first, frames: after };
    })()`);
    const astray = seen.frames.filter((frame) => {
      const whole = frame.filter(([src]) => src === seen.first);
      return whole.length !== 1 || (whole[0]?.[1] ?? 0) < 0.99;
    });
    expect(astray.slice(0, 6), "frames without that face once and whole").toEqual([]);
    expect(seen.frames.at(-1)?.map(([src]) => src)).toEqual([seen.first]);
  }, 120_000);
});

describe("app.review.26: the name that leaves stays where it was", () => {
  test("app.review.26: at 390×844 a longer name fades on its one line as a shorter one comes", async () => {
    const { before, leaving, line } = await nameLeaving(390, "열정가득", "불안함");
    expect(before[3]).toBeLessThan(line * 1.5);
    expectSameBox(leaving, before);
  }, 120_000);

  const own = (name: string) => (today: string) =>
    writing(
      today,
      '""',
      `{ id: 'emo_01936af8-a123-7abc-8def-000000000003', name: '${name}', emoji: '🌿' }`,
    );

  test("app.review.26: at 280 wide a name of one's own that fills two lines fades on the same two", async () => {
    const long = "아주 긴 이름임";
    const { before, leaving, line } = await nameLeaving(280, long, "불안함", own(long));
    expect(before[3]).toBeGreaterThan(line * 1.5);
    expectSameBox(leaving, before);
  }, 120_000);

  test("app.review.26: at 280 wide a word too long to break at fades where it stood", async () => {
    const long = "아주아주긴감정임";
    const { before, leaving, line, room } = await nameLeaving(280, long, "불안함", own(long));
    expect(before[3] > line * 1.5 || before[2] > room, "the word is more than its room").toBe(true);
    expectSameBox(leaving, before);
  }, 120_000);

  test("app.review.26: pressed on before a name has gone, each leaves from where it stood, and one pressed back to stands there", async () => {
    const tab = await openMoodStep(theLab(), "never");
    const seen = await tab.evaluate<ReadonlyArray<readonly [string, Box, Box]>>(`(async () => {
      const { until, press, radios, frames } = window.tile;
      const place = (name) => radios().findIndex((radio) => radio.getAttribute("aria-label").includes(name));
      const name = document.querySelector(${JSON.stringify(`section[aria-label="${m.record_step_mood()}"] p`)});
      /* the name's piece that says \`text\`, standing or leaving */
      const piece = (text) => [...name.firstElementChild.children].find((each) => each.textContent === text);
      const box = (text) => {
        const range = document.createRange();
        range.selectNodeContents(piece(text));
        const { left, top, width, height } = range.getBoundingClientRect();
        return [left, top, width, height];
      };
      /* where each name was drawn while it was the one standing */
      const stood = {};
      const pressed = async (text) => {
        press(place(text));
        await until(() => piece(text)?.hasAttribute("data-fade-active"));
        await frames(3);
        stood[text] ??= box(text);
      };
      await pressed("열정가득");
      /* every piece stays while the test runs: the name's fades run at a thousandth of their speed */
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (name.contains(this)) animation.playbackRate = 0.001;
        return animation;
      };
      const seen = [];
      const look = (when, text) => seen.push([when + ": " + text, stood[text], box(text)]);
      await pressed("불안함");
      look("one leaving", "열정가득");
      await pressed("설렘");
      look("two leaving", "열정가득");
      look("two leaving", "불안함");
      await pressed("열정가득");
      look("pressed back", "열정가득");
      look("pressed back", "불안함");
      look("pressed back", "설렘");
      return seen;
    })()`);
    expect(seen).toHaveLength(6);
    for (const [when, stood, now] of seen)
      for (const [at, value] of now.entries()) expect(value, when).toBeCloseTo(stood[at] ?? 0, 0);
  }, 120_000);
});

describe("a leaving inline piece stays where it was", () => {
  test("the link to choose a place, drawn past its line by a negative margin, fades from where it stood", async () => {
    await theLab().fresh();
    const link = 'a[href="/settings/weather/region"]';
    const tab = await theLab().openWhen(
      "/day",
      390,
      844,
      `document.querySelector('${link}') !== null`,
    );
    const seen = await tab.evaluate<{ before: Box; leaving: Box; left: boolean }>(`(async () => {
      const link = () => document.querySelector('${link}');
      const until = (condition) => {
        const { promise, resolve } = Promise.withResolvers();
        const started = performance.now();
        const ask = () => condition() || performance.now() - started > 8000 ? resolve() : requestAnimationFrame(ask);
        requestAnimationFrame(ask);
        return promise;
      };
      const box = () => {
        const { left, top, width, height } = link().getBoundingClientRect();
        return [left, top, width, height];
      };
      let still = 0;
      let at = "";
      await until(() => {
        still = String(box()) === at ? still + 1 : 0;
        at = String(box());
        return still > 20;
      });
      const before = box();
      /* the link's fade runs at a hundredth of its speed: it is there however late a frame comes */
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (link() !== null && this.contains(link())) animation.playbackRate = 0.01;
        return animation;
      };
      /* a place is chosen on another device, and the app reads the profile again as it is looked at once more */
      const chosen = await fetch("/v1/profiles/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "01936af8-a123-7abc-8def-000000000004" },
        body: JSON.stringify({ id: "me", homeRegion: "11440" }),
      });
      if (!chosen.ok) throw new Error(await chosen.text());
      const now = Date.now;
      Date.now = () => now() + 10 * 60_000;
      window.dispatchEvent(new Event("visibilitychange"));
      const leaving = () => link()?.closest("[data-fade-active], [inert]")?.hasAttribute("inert") === true;
      await until(leaving);
      let frames = 2;
      await until(() => (frames -= 1) < 0);
      return { before, leaving: box(), left: leaving() };
    })()`);
    expect(seen.left, "the link was measured as it left").toBe(true);
    expectSameBox(seen.leaving, seen.before);
  }, 120_000);
});

describe("app.review.27: reduced motion turned on while the next face is waited for", () => {
  test("app.review.27: at 390×844 the face that then comes is drawn at its full size", async () => {
    const tab = await openMoodStep(theLab(), "never");
    await tab.evaluate(`(async () => {
      const { until, press, others, hold, asked } = window.tile;
      hold(true);
      press(others()[0]);
      await until(() => asked() > 0);
    })()`);
    await tab.media({ reduceMotion: true });
    const [drawn, laid] = await tab.evaluate<readonly [number, number]>(`(async () => {
      const { read, until, frames, answer } = window.tile;
      await until(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
      await frames(3);
      answer();
      await until(() => read().length === 1 && read()[0][1] > 0.99);
      await frames(3);
      const picture = document.querySelector("[data-slot=mood-tile] img");
      return [picture.getBoundingClientRect().width, picture.offsetWidth];
    })()`);
    // as it is drawn, against the room it is laid out in: a scale left on it would show here
    expect(drawn).toBeCloseTo(laid, 0);
  }, 120_000);
});
