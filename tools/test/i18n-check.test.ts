/**
 * `paraglide-js compile` says "Successfully compiled" and exits 0 when it could not read its plugin and when a message
 * has a brace that is not a parameter. `bun run i18n:check` is what stops those (brief i18n-paraglide): here a scratch
 * web with one message file is made right, and then wrong in each of the ways the compiler lets through.
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, test } from "vite-plus/test";
import { checkMessages, compile } from "../i18n-check.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const scratchRoot = mkdtempSync(join(tmpdir(), "nabom-i18n-"));
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

const PLUGIN = "./node_modules/@inlang/plugin-message-format/dist/index.js";

/** A web with `messages/ko/day.json` and a screen that reads `day_add`; `change` makes it wrong in one way. */
const webWith = (
  name: string,
  change: { readonly plugin?: string; readonly text?: string; readonly listed?: boolean } = {},
): string => {
  const web = join(scratchRoot, name, "apps/web");
  mkdirSync(join(web, "project.inlang"), { recursive: true });
  mkdirSync(join(web, "messages/ko"), { recursive: true });
  mkdirSync(join(web, "src"), { recursive: true });
  // the compiler and its plugin are the real ones
  symlinkSync(join(ROOT, "apps/web/node_modules"), join(web, "node_modules"));
  cpSync(
    join(ROOT, "apps/web/project.inlang/paraglide.config.ts"),
    join(web, "project.inlang/paraglide.config.ts"),
  );
  writeFileSync(
    join(web, "project.inlang/settings.json"),
    JSON.stringify({
      baseLocale: "ko",
      locales: ["ko"],
      modules: [change.plugin ?? PLUGIN],
      "plugin.inlang.messageFormat": {
        pathPattern: change.listed === false ? [] : ["./messages/{locale}/day.json"],
      },
    }),
  );
  writeFileSync(
    join(web, "messages/ko/day.json"),
    JSON.stringify({ day_add: change.text ?? "일정 {title} 추가" }),
  );
  writeFileSync(join(web, "src/screen.ts"), "export const label = m.day_add({ title: 'x' });\n");
  return web;
};

describe("i18n-paraglide: what the compiler lets through is stopped by the check", () => {
  test("a catalog that is right compiles and is whole", async () => {
    expect(await checkMessages(webWith("right"))).toEqual([]);
  });

  test("a plugin the compiler cannot read is a problem, though it says it compiled", async () => {
    const problems = await checkMessages(
      webWith("plugin", { plugin: "./node_modules/@inlang/none/index.js" }),
    );
    expect(problems.some((line) => line.startsWith("compiler:"))).toBe(true);
  });

  test("a brace that is not a parameter is a problem, though it compiles to a string with the brace in it", async () => {
    const problems = await checkMessages(webWith("brace", { text: "일정 {title 추가" }));
    expect(problems).toContain(
      'messages/ko/day.json: "day_add" has a brace that is not a {parameter}',
    );
  });

  test("a message file that settings.json does not list is a problem: it would never be compiled", async () => {
    const problems = await checkMessages(webWith("unlisted", { listed: false }));
    expect(problems).toContain(
      "messages/ko/day.json is not in settings.json: it is never compiled",
    );
  });

  test("the Vite plugin leaves the folder the compiler made as it is: the tests that build the app and the ones that bundle its modules share it", () => {
    const web = join(ROOT, "apps/web");
    const outdir = join(web, "src/shared/i18n/paraglide");
    const files = ["runtime.js", "runtime.d.ts", "messages/ko.js", "messages/_index.js"];
    expect(compile(web)).toEqual([]);
    const before = files.map((file) => readFileSync(join(outdir, file), "utf8"));
    // the runtime the page of a real-browser test runs is a classic script, which has no `import.meta`
    expect(before[0]).not.toContain("import.meta");
    const dist = mkdtempSync(join(scratchRoot, "dist-"));
    execFileSync(join(ROOT, "node_modules/.bin/vp"), ["build", "--outDir", dist, "--emptyOutDir"], {
      cwd: web,
      stdio: "pipe",
      env: { ...process.env, NODE_ENV: "production" },
    });
    expect(files.map((file) => readFileSync(join(outdir, file), "utf8"))).toEqual(before);
  }, 120_000);
});
