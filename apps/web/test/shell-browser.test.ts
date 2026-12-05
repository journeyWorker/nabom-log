/**
 * The shell's parts that move, in a real browser on the app's own style sheet (`support/appbar-lab.ts`, the screen
 * `shell`): the folding group (Avara `ui-accordion`), the status pill (Avara `live-pulse-pill`) and the skeleton's light
 * (Avara `skeleton`), with and without reduced motion. What is read is where things were, frame by frame.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openAppBarLab, untilTrue, type AppBarLab } from "./support/appbar-lab.ts";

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

interface Frame {
  readonly at: number;
  readonly top: number;
}

/** Presses the group's head, then reads the top of the line under the group at each frame for 400ms. */
const FOLD = `(async () => {
  const below = () => document.querySelector("[data-below]").getBoundingClientRect().top;
  const frames = [{ at: 0, top: below() }];
  const started = performance.now();
  document.querySelector("[data-slot=accordion-trigger]").click();
  await new Promise((done) => {
    const frame = () => {
      const at = performance.now() - started;
      frames.push({ at, top: below() });
      if (at < 400) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  return frames;
})()`;

/** The boxes of the head's title and the status place, and what the pill draws (the ring: whether it is drawn and moves). */
const HEAD = `(() => {
  const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  const ring = document.querySelector("[data-slot=status-pulse]");
  const style = ring === null ? null : getComputedStyle(ring);
  return {
    title: box(document.querySelector("[data-slot=app-bar] h1")),
    place: box(document.querySelector("[data-slot=status-slot]")),
    ring: style === null ? "none" : style.display === "none" ? "hidden" : style.animationName,
  };
})()`;

const LIGHT = `(() => {
  const light = document.querySelector("[data-slot=skeleton] > span");
  const style = getComputedStyle(light);
  return style.display === "none" ? "hidden" : style.animationName;
})()`;

describe("app.design.72: a group that folds opens in 200ms and what is below gives room as it opens", () => {
  test("app.design.72: 2개 더 pressed: the line under it goes down through the places between and stands by 260ms; 접기 brings it back the same way", async () => {
    const tab = await needLab().open("shell", 412);
    const open = await tab.evaluate<ReadonlyArray<Frame>>(FOLD);
    const from = (open[0] as Frame).top;
    const to = (open[open.length - 1] as Frame).top;
    // two lines of 48px come in: the line under moves down by them
    expect(to - from).toBeGreaterThan(90);
    expect(open.some((frame) => frame.top > from + 5 && frame.top < to - 5)).toBe(true);
    const settled = open.filter((frame) => Math.abs(frame.top - to) > 0.6).at(-1)?.at ?? 0;
    expect(settled).toBeGreaterThan(80);
    expect(settled).toBeLessThan(260);
    for (let i = 1; i < open.length; i += 1)
      expect((open[i] as Frame).top).toBeGreaterThanOrEqual((open[i - 1] as Frame).top - 0.01);
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=accordion-trigger]").getAttribute("aria-expanded") === "true"`,
    );
    const shut = await tab.evaluate<ReadonlyArray<Frame>>(FOLD);
    expect(shut.some((frame) => frame.top < to - 5 && frame.top > from + 5)).toBe(true);
    expect(Math.abs((shut[shut.length - 1] as Frame).top - from)).toBeLessThan(0.6);
  }, 60_000);
});

describe("app.design.73: the status pill pulses only while writes go up, and no status moves the head", () => {
  test("app.design.73: writes going up: a ring spreads from the disc; no connection: a still disc; the title and the place stand where they stood with no status", async () => {
    const tab = await needLab().open("shell", 412);
    const none = await tab.evaluate<{ title: Array<number>; place: Array<number>; ring: string }>(
      HEAD,
    );
    expect(none.ring).toBe("none");
    for (const name of ["going", "offline", "rejected"]) {
      await tab.evaluate(`window.setStatus(${JSON.stringify(name)})`);
      await untilTrue(tab, `document.querySelector("[data-slot=status-slot] button") !== null`);
      const now = await tab.evaluate<{ title: Array<number>; place: Array<number>; ring: string }>(
        HEAD,
      );
      expect(now.title, name).toEqual(none.title);
      expect(now.place, name).toEqual(none.place);
      expect(now.ring, name).toBe(name === "going" ? "ripple" : "none");
    }
  }, 60_000);
});

describe("app.design.74: with reduced motion the shell's loops are not drawn and a group opens at once", () => {
  test("app.design.74: reduced motion: no ring on the pill of writes going up, no light on the skeleton, and the line under a group is at its new place from the first frame", async () => {
    const tab = await needLab().open("shell", 412, true);
    await tab.evaluate(`window.setStatus("going")`);
    await untilTrue(tab, `document.querySelector("[data-slot=status-slot] button") !== null`);
    const head = await tab.evaluate<{ ring: string }>(HEAD);
    expect(head.ring).toBe("hidden");
    expect(await tab.evaluate<string>(LIGHT)).toBe("hidden");
    const open = await tab.evaluate<ReadonlyArray<Frame>>(FOLD);
    const to = (open[open.length - 1] as Frame).top;
    expect(to - (open[0] as Frame).top).toBeGreaterThan(90);
    for (const frame of open.slice(2)) expect(Math.abs(frame.top - to)).toBeLessThan(0.6);
  }, 60_000);

  test("app.design.74: without it, the skeleton's light crosses it", async () => {
    const tab = await needLab().open("shell", 412);
    expect(await tab.evaluate<string>(LIGHT)).toBe("shimmer");
  }, 60_000);
});

test("app.motion: status enters and leaves within the same 44px head slot", async () => {
  const tab = await needLab().open("shell", 412);
  const frames = await tab.evaluate<ReadonlyArray<{ opacity: number; x: number; width: number }>>(
    `(async () => {
      const frames = [];
      for (const state of ["offline", "none"]) {
        window.setStatus(state);
        const deadline = performance.now() + 1200;
        while (performance.now() < deadline) {
          const next = Promise.withResolvers();
          requestAnimationFrame(next.resolve);
          await next.promise;
          const slot = document.querySelector("[data-slot=status-slot]");
          const layer = slot.querySelector("button")?.parentElement;
          if (!layer) continue;
          const opacity = Number(getComputedStyle(layer).opacity);
          if (opacity <= 0 || opacity >= 1 || layer.inert !== (state === "none")) continue;
          const { x, width } = slot.getBoundingClientRect();
          frames.push({ opacity, x, width });
          if (state === "offline") {
            await Promise.all(layer.getAnimations().map((animation) => animation.finished));
          }
          break;
        }
      }
      return frames;
    })()`,
  );
  expect(frames).toHaveLength(2);
  expect(frames.map(({ width }) => width)).toEqual([44, 44]);
  expect(frames[0]?.x).toBe(frames[1]?.x);
  await untilTrue(tab, '!document.querySelector("[data-slot=status-slot] button")');
}, 30_000);

test("app.motion: pending, loaded and error faces crossfade without moving the next slot", async () => {
  const tab = await needLab().open("shell", 412);
  const checks = await tab.evaluate<
    ReadonlyArray<{ steady: boolean; both: boolean }>
  >(`(async () => {
    const slot = document.querySelector("[data-query]");
    const below = slot.querySelector("[data-query-below]");
    const top = below.getBoundingClientRect().top;
    const checks = [];
    for (const text of ["읽은 내용", "읽지 못했어요"]) {
      slot.querySelector("button").click();
      const until = performance.now() + 1500;
      let steady = true;
      let both = false;
      while (performance.now() < until) {
        const next = Promise.withResolvers();
        requestAnimationFrame(next.resolve);
        await next.promise;
        steady &&= below.getBoundingClientRect().top === top;
        const outgoing = slot.querySelector("[inert]");
        const incoming = slot.querySelector("[data-fade-active]");
        if (outgoing && incoming?.textContent === text) {
          const opacities = [outgoing, incoming].map((face) => Number(getComputedStyle(face).opacity));
          both ||= opacities.every((opacity) => opacity > 0 && opacity < 1);
        }
        if (both && !outgoing) break;
      }
      checks.push({ steady, both });
    }
    return checks;
  })()`);
  expect(checks).toEqual([
    { steady: true, both: true },
    { steady: true, both: true },
  ]);
}, 30_000);
