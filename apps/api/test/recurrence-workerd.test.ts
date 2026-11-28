import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Miniflare } from "miniflare";
import { expect, test } from "vite-plus/test";

const ENTRY = `import { expandRrule } from ${JSON.stringify(
  join(import.meta.dirname, "../../../packages/domain/src/schedule/recurrence.ts"),
)};
export default {
  fetch(): Response {
    return Response.json({
      temporal: typeof Temporal,
      second: expandRrule("FREQ=MONTHLY;BYDAY=2SA", "2026-11-28", "2026-11-01", "2027-03-31"),
      clamp: expandRrule("FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1", "2026-01-31", "2026-02-01", "2026-04-30"),
    });
  },
};
`;

test("schedule.rule.18: the library that expands a rule runs in workerd, which has no Temporal, and makes the same days", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nabom-workerd-"));
  try {
    writeFileSync(join(dir, "entry.ts"), ENTRY);
    const built = spawnSync(
      "bun",
      [
        "build",
        join(dir, "entry.ts"),
        "--target=browser",
        "--format=esm",
        `--outfile=${join(dir, "worker.js")}`,
      ],
      { encoding: "utf8" },
    );
    expect(built.status).toBe(0);
    const contents = readFileSync(join(dir, "worker.js"), "utf8");
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "recurrence",
            compatibilityDate: "2026-11-17",
            manifest: {
              mainModule: "index.js",
              modules: { "index.js": { type: "esm", contents } },
            },
          },
        },
      ],
    });
    try {
      const answer = await (await mf.dispatchFetch("http://worker/")).json();
      expect(answer).toEqual({
        temporal: "object",
        second: ["2026-12-12", "2027-01-09", "2027-02-13", "2027-03-13"],
        clamp: ["2026-02-28", "2026-03-31", "2026-04-30"],
      });
    } finally {
      await mf.dispose();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
