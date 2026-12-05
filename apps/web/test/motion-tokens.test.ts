import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import { DURATIONS, EASES } from "~/shared/ui/motion/tokens.ts";

const css = readFileSync(new URL("../src/app/styles/tokens.css", import.meta.url), "utf8");

describe("app.motion.01: the numbers `motion` is given are the lengths and curves of tokens.css", () => {
  test("app.motion.01: durations and easing curves are the same in both", () => {
    const ms = (name: string): number =>
      Number(new RegExp(`--transition-duration-${name}: (\\d+)ms`).exec(css)?.[1]) / 1000;
    const bezier = (name: string): ReadonlyArray<number> =>
      (new RegExp(`--ease-${name}: cubic-bezier\\(([^)]+)\\)`).exec(css)?.[1] ?? "")
        .split(",")
        .map(Number);
    expect(DURATIONS.instant).toBe(ms("instant"));
    expect(DURATIONS.fast).toBe(ms("fast"));
    expect(DURATIONS.base).toBe(ms("base"));
    expect([...EASES.enter]).toEqual(bezier("enter"));
    expect([...EASES.exit]).toEqual(bezier("exit"));
  });
});
