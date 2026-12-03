/**
 * `bun run i18n:check`: compiles the web app's screen copy with Paraglide JS and checks what the compiler lets through.
 *
 *   bun run i18n:check               # apps/web of this repo
 *   bun run i18n:check --root <dir>  # another tree (the tests use a scratch one)
 *   bun run i18n:compile             # only compiles (`--compile`): what `bun install` and the tests run
 *
 * `paraglide-js compile` exits 0 with "Successfully compiled" when it could not read the message format plugin (it only
 * warns) and when a message has a brace that is not a parameter (it writes a string with the brace in it). So this
 * script reads the compiler's output for warnings and errors, and checks the sources it compiled itself:
 *
 * - the files listed in `project.inlang/settings.json` are the files in `messages/<locale>/` (a file that is not listed
 *   is never compiled, and nothing says so);
 * - every key is flat snake_case, starts with its file's name (`day_add` in `day.json`) and is in one file only;
 * - every message holds text and `{name}` parameters, nothing else between braces;
 * - the compiled module has exactly the keys of the files (none missing, none left over from an earlier compile);
 * - every message is used by a screen (`m.<key>`, or the build's `word(...)` for the card before the app runs): a message
 *   nothing reads misleads whoever edits the copy.
 *
 * It is also the compile step of `typecheck` and of the tests (`tools/i18n-setup.ts`): the output is never committed.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { field, isRecord, parseJsonc } from "./lib/jsonc.ts";

const KEY = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const PARAMETER = /\{[A-Za-z_][A-Za-z0-9_]*\}/g;

/** The compiler says nothing when it is told it runs in a test (`TEST`, `NODE_ENV=test`: vitest sets both), and its words are what this reads. */
const withoutTestFlags = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(env).filter(([name]) => name !== "TEST" && name !== "NODE_ENV"),
  );

/** The compiler's own output: what a run says, and whether it can be trusted. */
export const compile = (web: string): ReadonlyArray<string> => {
  const bin = join(web, "node_modules/.bin/paraglide-js");
  if (!existsSync(bin)) return [`the compiler is not installed (${bin}): run bun install`];
  const run = spawnSync(bin, ["compile", "--project", "./project.inlang"], {
    cwd: web,
    env: withoutTestFlags(process.env),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${run.stdout}${run.stderr}`;
  const lines = output
    .split("\n")
    .filter((line) => /\[(warn|error)\]/.test(line) || line.startsWith("Error"));
  const problems = lines.map((line) => `compiler: ${line.trim()}`);
  if (run.status !== 0) problems.push(`compiler: exit ${String(run.status)}`);
  if (!output.includes("Successfully compiled"))
    problems.push("compiler: it did not say it compiled");
  return problems;
};

interface Catalog {
  /** Key to the file it is in. */
  readonly keys: ReadonlyMap<string, string>;
  readonly problems: ReadonlyArray<string>;
}

/** The catalogs of `messages/<locale>/*.json` with what is wrong with their files, keys and braces. */
export const readCatalog = (web: string): Catalog => {
  const problems: string[] = [];
  const keys = new Map<string, string>();
  const settings = parseJsonc(readFileSync(join(web, "project.inlang/settings.json"), "utf8"));
  const locales = field(settings, "locales");
  const listed = field(field(settings, "plugin.inlang.messageFormat"), "pathPattern");
  if (!Array.isArray(locales) || !Array.isArray(listed)) {
    return { keys, problems: ["project.inlang/settings.json: locales and pathPattern are lists"] };
  }
  for (const locale of locales as ReadonlyArray<string>) {
    const dir = join(web, "messages", locale);
    const onDisk = existsSync(dir)
      ? readdirSync(dir)
          .filter((name) => name.endsWith(".json"))
          .toSorted()
      : [];
    const named = (listed as ReadonlyArray<string>)
      .filter((pattern) => pattern.includes(`/${locale}/`) || pattern.includes("{locale}"))
      .map((pattern) => pattern.replace("{locale}", locale).split("/").at(-1) ?? "")
      .toSorted();
    for (const name of onDisk.filter((each) => !named.includes(each)))
      problems.push(`messages/${locale}/${name} is not in settings.json: it is never compiled`);
    for (const name of named.filter((each) => !onDisk.includes(each)))
      problems.push(`settings.json lists messages/${locale}/${name}, which is not there`);
    for (const name of onDisk) {
      const path = `messages/${locale}/${name}`;
      const parsed = parseJsonc(readFileSync(join(web, path), "utf8"));
      if (!isRecord(parsed)) {
        problems.push(`${path}: not an object`);
        continue;
      }
      const group = name.slice(0, -".json".length);
      for (const [key, text] of Object.entries(parsed)) {
        if (typeof text !== "string")
          problems.push(`${path}: "${key}" is not text (the keys are flat)`);
        else if (text.replace(PARAMETER, "").match(/[{}]/) !== null)
          problems.push(`${path}: "${key}" has a brace that is not a {parameter}`);
        if (!KEY.test(key)) problems.push(`${path}: "${key}" is not snake_case`);
        else if (!key.startsWith(`${group.replaceAll("-", "_")}_`))
          problems.push(`${path}: "${key}" does not start with "${group}_"`);
        if (locale !== "ko") continue;
        const other = keys.get(key);
        if (other !== undefined) problems.push(`${path}: "${key}" is also in ${other}`);
        else keys.set(key, path);
      }
    }
  }
  return { keys, problems };
};

const sourcesBelow = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "paraglide") return [];
    if (statSync(path).isDirectory()) return sourcesBelow(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });

/**
 * The keys of `m.<key>` that the screens (everything under `src/`) read, and the words the build writes into the page
 * for the card shown before any of the app runs (`word("<file>", "<key>")` in `vite.config.ts`, D126).
 */
const usedKeys = (web: string): ReadonlySet<string> => {
  const used = new Set<string>();
  for (const path of sourcesBelow(join(web, "src")))
    for (const hit of readFileSync(path, "utf8").matchAll(/\bm\.([a-z][a-z0-9_]*)/g))
      used.add(hit[1] as string);
  const config = join(web, "vite.config.ts");
  if (existsSync(config))
    for (const hit of readFileSync(config, "utf8").matchAll(
      /\bword\(\s*"[a-z_]+",\s*"([a-z][a-z0-9_]*)"\s*\)/g,
    ))
      used.add(hit[1] as string);
  return used;
};

/** The keys the compiled module exports. */
const compiledKeys = async (web: string): Promise<ReadonlySet<string>> => {
  const file = join(web, "src/shared/i18n/paraglide/messages/_index.js");
  if (!existsSync(file)) return new Set();
  const module = (await import(`${pathToFileURL(file).href}?${String(Date.now())}`)) as Record<
    string,
    unknown
  >;
  return new Set(Object.keys(module).filter((name) => name !== "default"));
};

/** Compiles `web` and returns everything that is wrong with its copy; empty is clean. */
export const checkMessages = async (web: string): Promise<ReadonlyArray<string>> => {
  const problems = [...compile(web)];
  const catalog = readCatalog(web);
  problems.push(...catalog.problems);
  const compiled = await compiledKeys(web);
  for (const key of catalog.keys.keys())
    if (!compiled.has(key)) problems.push(`"${key}" is in the files but was not compiled`);
  for (const key of compiled)
    if (!catalog.keys.has(key)) problems.push(`"${key}" was compiled but is in no file`);
  const used = usedKeys(web);
  for (const [key, path] of catalog.keys)
    if (!used.has(key)) problems.push(`${path}: "${key}" is not used by any screen`);
  return problems;
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const root =
    rootIndex === -1 ? resolve(import.meta.dirname, "..") : resolve(args[rootIndex + 1] ?? ".");
  const web = join(root, "apps/web");
  const problems = args.includes("--compile") ? compile(web) : await checkMessages(web);
  for (const problem of problems) console.error(`i18n:check: ${problem}`);
  if (problems.length === 0)
    console.log(
      args.includes("--compile")
        ? "i18n:compile: compiled"
        : "i18n:check: the copy compiles and is whole",
    );
  process.exit(problems.length === 0 ? 0 : 1);
}
