/** `no-ambient-time`: only an entry tells time, and no comment passes a file that is not one. */
import { resolve } from "node:path";
import { expect, test } from "vite-plus/test";
import { parseAst } from "vite/rolldown/parseAst";
import { noAmbientTime } from "../arch-check/rules-boundaries.ts";
import type { SourceFile } from "../arch-check/source.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const file = (path: string, text: string): SourceFile => ({
  path,
  text,
  program: parseAst(text, { lang: "ts" }),
});

test("a reason written above a clock read does not pass it, and an entry reads the clock freely", () => {
  const text =
    "// ambient-time: the wall time is a log field, not a use case's clock\nexport const at = Date.now();\n";
  const found = noAmbientTime.run(
    [file("apps/api/src/request-log.ts", text), file("apps/api/src/main.ts", text)],
    { root: ROOT },
  );
  expect(found.map(({ path, line }) => ({ path, line }))).toEqual([
    { path: "apps/api/src/request-log.ts", line: 2 },
  ]);
});
