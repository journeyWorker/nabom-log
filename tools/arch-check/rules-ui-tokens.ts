import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { TOKEN_SCALES } from "../../apps/web/src/shared/lib/classes/cn.ts";
import { DURATIONS, EASES } from "../../apps/web/src/shared/ui/motion/tokens.ts";
import { field, isRecord, parseJsonc } from "../lib/jsonc.ts";
import type { ArchRule, Violation } from "./rule.ts";
import { blockOf, TOKEN_FILES } from "./rules-tokens.ts";

const STEP = /^(xs|sm|md|lg|\d?xl)$/;
const declaredScales = (css: string, prefix: string): ReadonlyArray<string> =>
  [...css.matchAll(new RegExp(`^\\s*--${prefix}-([a-z0-9-]+?):`, "gm"))]
    .map((match) => match[1] ?? "")
    .filter((name) => !name.includes("--") && !STEP.test(name));

type Lab = readonly [number, number, number];

function labOf(value: string): Lab | undefined {
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(value);
  if (match === null) return undefined;
  const hue = (Number(match[3]) * Math.PI) / 180;
  const chroma = Number(match[2]);
  return [Number(match[1]), chroma * Math.cos(hue), chroma * Math.sin(hue)];
}

function emotionDistances(css: string, report: (message: string) => void): void {
  for (const [theme, selector] of [
    ["light", ":root"],
    ["dark", ".dark"],
  ] as const) {
    const tiles = new Map<number, Lab>();
    for (const [name, value] of blockOf(css, selector)) {
      const match = /^--emotion-(\d+)$/.exec(name);
      if (match === null) continue;
      const lab = labOf(value);
      if (lab === undefined) report(`${theme} ${name} is not a readable OKLCH color`);
      else tiles.set(Number(match[1]), lab);
    }
    const check = (id: number, other: number, minimum: number) => {
      const a = tiles.get(id);
      const b = tiles.get(other);
      if (
        a === undefined ||
        b === undefined ||
        Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < minimum
      )
        report(
          `${theme} emotion tiles ${id} and ${other} must be at least ${minimum} apart in OKLab`,
        );
    };
    if (theme === "light") {
      check(14, 7, 0.015);
      check(14, 13, 0.015);
    }
    for (const id of tiles.keys())
      if (id >= 15) for (const other of tiles.keys()) if (other < id) check(id, other, 0.0158);
  }
}

export const uiTokenConsistency: ArchRule = {
  id: "ui-token-consistency",
  run: (_sources, { root }) => {
    const path = TOKEN_FILES[1];
    if (!existsSync(join(root, path))) return [];
    const css = readFileSync(join(root, path), "utf8");
    const violations: Violation[] = [];
    const report = (message: string) => {
      violations.push({ rule: "ui-token-consistency", path, line: 1, message });
    };
    for (const [scale, names] of Object.entries(TOKEN_SCALES)) {
      const declared = declaredScales(css, scale === "duration" ? "transition-duration" : scale);
      const registered: ReadonlyArray<string> = names;
      if (
        declared.length !== registered.length ||
        declared.some((name) => !registered.includes(name))
      )
        report(`${scale}: class merge names must match the declared CSS scale`);
    }
    const lengths = [
      ["transition-duration-instant", DURATIONS.instant],
      ["transition-duration-fast", DURATIONS.fast],
      ["transition-duration-base", DURATIONS.base],
      ["motion-enter", DURATIONS.base],
      ["motion-exit", DURATIONS.fast],
      ["motion-fade", DURATIONS.fast],
    ] as const;
    for (const [name, seconds] of lengths) {
      const ms = new RegExp(`--${name}:\\s*(\\d+)ms\\s*;`).exec(css)?.[1];
      if (Number(ms) / 1000 !== seconds) report(`--${name}: CSS and motion values differ`);
    }
    for (const [name, curve] of [
      ["enter", EASES.enter],
      ["in", EASES.exit],
    ] as const) {
      const points = new RegExp(`--ease-${name}:\\s*cubic-bezier\\(([^)]+)\\)`)
        .exec(css)?.[1]
        ?.split(",")
        .map(Number);
      if (points?.length !== 4 || curve.some((value, at) => points[at] !== value))
        report(`--ease-${name}: CSS and motion curves differ`);
    }
    if (
      !/--space-margin:\s*[1-9]\d*px\s*;/.test(css) ||
      !/--spacing-margin:\s*var\(--space-margin\)\s*;/.test(css)
    )
      report("the margin utility must read the vivid --space-margin role");
    if (!/--shadow-xl:\s*0\s+[^;]+;/.test(css))
      report("dialogs must have the vivid --shadow-xl token");
    if (!blockOf(css, ".dark").get("--float-shadow")?.startsWith("inset 0 1px 0"))
      report("dark floating surfaces need an inset 1px top edge");
    if (!/--shadow-float:\s*var\(--float-shadow\)/.test(css))
      report("shadow-float must read the theme-specific float shadow");
    if (!blockOf(css, ":root").get("--float-shadow")?.startsWith("0 14px 30px"))
      report("light floating surfaces need the raised shadow");
    for (const [selector, text] of [
      [":root", "var(--green-700)"],
      [".dark", "var(--green-400)"],
    ] as const) {
      const colors = blockOf(css, selector);
      if (colors.get("--primary") !== "var(--green-400)" || colors.get("--primary-text") !== text)
        report(`${selector}: filled green and green text must use their documented palette steps`);
    }
    const indexPath = "apps/web/src/app/styles/index.css";
    if (existsSync(join(root, indexPath))) {
      const index = readFileSync(join(root, indexPath), "utf8");
      const utility = /\.pb-above-bar\s*\{([^}]*)\}/.exec(index)?.[1] ?? "";
      if (
        !utility.includes("var(--bar-room") ||
        !utility.includes("env(safe-area-inset-bottom)") ||
        !/scroll-padding-bottom:[^;]*var\(--bar-room[^;]*env\(safe-area-inset-bottom\)/.test(index)
      )
        violations.push({
          rule: "ui-token-consistency",
          path: indexPath,
          line: 1,
          message:
            "tab content and scroll padding must leave room for the bar and bottom safe area",
        });
    }
    const htmlPath = "apps/web/index.html";
    if (
      existsSync(join(root, htmlPath)) &&
      !readFileSync(join(root, htmlPath), "utf8").includes(
        '<meta name="text-scale" content="scale" />',
      )
    )
      violations.push({
        rule: "ui-token-consistency",
        path: htmlPath,
        line: 1,
        message: "the app must honor browser text scaling",
      });
    const productPath = TOKEN_FILES[2];
    if (existsSync(join(root, productPath)))
      emotionDistances(readFileSync(join(root, productPath), "utf8"), (message) => {
        violations.push({ rule: "ui-token-consistency", path: productPath, line: 1, message });
      });
    return violations;
  },
};

const OTHER_HEADLESS =
  /^(?:@base-ui\/react|@internationalized\/|@react-aria\/|@react-stately\/|react-aria|react-stately|react-wheel-picker|react-day-picker|gsap|@gsap\/)/;

export const webHeadlessDependencies: ArchRule = {
  id: "web-headless-dependencies",
  run: (_sources, { root }) => {
    const path = "apps/web/package.json";
    if (!existsSync(join(root, path))) return [];
    const manifest = parseJsonc(readFileSync(join(root, path), "utf8"));
    const dependencies = field(manifest, "dependencies");
    const devDependencies = field(manifest, "devDependencies");
    const violations: Violation[] = [];
    const report = (message: string) => {
      violations.push({ rule: "web-headless-dependencies", path, line: 1, message });
    };
    if (field(dependencies, "radix-ui") === undefined)
      report("Radix must be a production dependency");
    for (const group of [dependencies, devDependencies])
      if (isRecord(group))
        for (const name of Object.keys(group))
          if (OTHER_HEADLESS.test(name)) report(`remove ${name}`);
    return violations;
  },
};
