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
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Script } from "node:vm";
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
    const dist = mkdtempSync(join(scratchRoot, "dist-"));
    // the page of a real-browser test runs the runtime in a classic script, built by `bun build`: it has to parse as one
    const probe = join(dist, "probe.js");
    const classic = join(dist, "classic.js");
    writeFileSync(
      probe,
      `import * as runtime from ${JSON.stringify(join(outdir, "runtime.js"))};\nglobalThis.runtime = runtime;\n`,
    );
    execFileSync(
      "bun",
      ["build", probe, "--outfile", classic, "--target=browser", "--format=iife"],
      { stdio: "pipe" },
    );
    expect(() => new Script(readFileSync(classic, "utf8"))).not.toThrow();
    // a compile that changes nothing writes nothing: a file written again has a new time, whatever its bytes
    const written = () =>
      files.map((file) => statSync(join(outdir, file), { bigint: true }).mtimeNs);
    const before = written();
    execFileSync(
      join(ROOT, "node_modules/.bin/vp"),
      ["build", "--outDir", join(dist, "site"), "--emptyOutDir"],
      { cwd: web, stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } },
    );
    expect(written()).toEqual(before);
  }, 120_000);
});
