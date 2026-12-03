/**
 * What the device keeps of the writes the server applied (`persist.ts`, D82) hears only of those writes: one kept, or
 * ones let go, each told as what changed. A read that lands changes none of them and is not told: every read of the app
 * would otherwise write the device's copy again, and a window that holds none of them would put its nothing over what
 * another window keeps there (code review 2026.12.04-1 arch-041-03).
 */
import { afterEach, describe, expect, test } from "vite-plus/test";
import type { OutboxRow } from "~/shared/outbox/db.ts";
import {
  holdApplied,
  onAppliedChange,
  readAsked,
  readLanded,
  releaseApplied,
  type AppliedChange,
} from "~/shared/outbox/settling.ts";

const row = (key: string): OutboxRow => ({
  key,
  owner: "usr_a",
  operation: "plan-items.create",
  input: { id: `itm_${key}`, title: key },
  createdAt: 0,
});

afterEach(() => {
  releaseApplied(() => true);
});

describe("app.pwa.25: what the device keeps of the applied writes is told only what changed of them", () => {
  test("app.pwa.25: a write kept and writes let go are told, each as itself; a read that lands is not", () => {
    const heard: Array<{ kept: ReadonlyArray<string>; gone: ReadonlyArray<string> }> = [];
    const stop = onAppliedChange((change: AppliedChange) =>
      heard.push({
        kept: change.kept.map((each) => each.key),
        gone: change.gone.map((each) => each.key),
      }),
    );
    const read = {};
    holdApplied(row("one"));
    readAsked(read);
    readLanded(read);
    holdApplied(row("two"));
    readLanded(read);
    releaseApplied((each) => each.key === "one");
    // nothing left to let go of that `reflected` names: nothing changed, nothing is told
    releaseApplied((each) => each.key === "one");
    stop();
    holdApplied(row("three"));
    expect(heard).toEqual([
      { kept: ["one"], gone: [] },
      { kept: ["two"], gone: [] },
      { kept: [], gone: ["one"] },
    ]);
  });
});
