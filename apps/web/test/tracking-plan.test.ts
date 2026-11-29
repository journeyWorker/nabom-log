import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, test } from "vite-plus/test";
import { Event } from "~/shared/telemetry/events.ts";

const SRC = new URL("../src", import.meta.url).pathname;
const PLAN = new URL("../../../docs/agents/tracking-plan.md", import.meta.url).pathname;

const sourcesUnder = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "paraglide") return [];
    return statSync(path).isDirectory() ? sourcesUnder(path) : /\.tsx?$/.test(name) ? [path] : [];
  });

describe("the tracking plan", () => {
  const names = Object.values(Event);

  test("every event is `Object Action` in Title Case, and no two are the same", () => {
    for (const name of names) expect(name, name).toMatch(/^[A-Z][a-z]+(?: [A-Z][a-z]+)+$/);
    expect(new Set(names).size).toBe(names.length);
  });

  test("every event is in docs/agents/tracking-plan.md", () => {
    const plan = readFileSync(PLAN, "utf8");
    for (const name of names) expect(plan, name).toContain(`\`${name}\``);
  });

  test("an event name is written in events.ts only: the screens ask for `Event.…`", () => {
    for (const file of sourcesUnder(SRC)) {
      if (file.endsWith("shared/telemetry/events.ts")) continue;
      const text = readFileSync(file, "utf8");
      for (const name of names)
        expect(text.includes(`"${name}"`), `${name} in ${relative(SRC, file)}`).toBe(false);
    }
  });
});
