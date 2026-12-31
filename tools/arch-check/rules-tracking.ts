import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Event } from "../../apps/web/src/shared/telemetry/events.ts";
import type { ArchRule, Violation } from "./rule.ts";

const CATALOG = "apps/web/src/shared/telemetry/events.ts";
const PLAN = "docs/agents/040-tracking-plan.md";
const EVENT_NAME = /^[A-Z][a-z]+(?: [A-Z][a-z]+)+$/;

export const trackingPlan: ArchRule = {
  id: "tracking-plan",
  run: (sources, { root }) => {
    if (!sources.some((source) => source.path === CATALOG)) return [];
    const names = Object.values(Event);
    const violations: Violation[] = [];
    const report = (path: string, message: string) => {
      violations.push({ rule: "tracking-plan", path, line: 1, message });
    };
    if (new Set(names).size !== names.length) report(CATALOG, "event names must be unique");
    for (const name of names)
      if (!EVENT_NAME.test(name))
        report(CATALOG, `event ${name} must use Title Case Object Action`);
    if (!existsSync(join(root, PLAN))) report(PLAN, "the tracking plan is missing");
    else {
      const plan = readFileSync(join(root, PLAN), "utf8");
      for (const name of names)
        if (!plan.includes(`\`${name}\``)) report(PLAN, `document event ${name}`);
    }
    for (const { path, text } of sources) {
      if (path === CATALOG || !path.startsWith("apps/web/src/") || path.includes("/paraglide/"))
        continue;
      for (const name of names)
        if (text.includes(`"${name}"`)) report(path, `use the Event constant for ${name}`);
    }
    return violations;
  },
};
