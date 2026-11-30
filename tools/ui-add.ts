/**
 * `bun run ui:add <item…>`: installs shadcn registry items (`@avara-ui/<name>`, a shadcn name) into apps/web and puts
 * what they write where the web app keeps it.
 *
 *   bun run ui:add @avara-ui/card-stack-motion
 *   bun run ui:add @avara-ui/toast --dry-run   # what shadcn would write, nothing moved
 *
 * Avara UI items name their own targets (`components/custom/…`, `components/ui/…`, `lib/…`), and shadcn writes a
 * file with a target there whatever `components.json` says. The web app is Feature-Sliced (`src/shared/…`), so after
 * `shadcn add` this moves:
 *
 * - `src/components/custom/**` to `src/shared/ui/avara/**`;
 * - `src/components/ui/<f>` to `src/shared/ui/<f>`;
 * - `src/lib/**` to `src/shared/lib/avara/**`;
 *
 * a file with the name of one already there replaces it (the shared component is swapped for the item's, D92), and
 * rewrites the `~/components/custom/`, `~/components/ui/` and `~/lib/` imports of the moved files to match, and the
 * `@radix-ui/react-<name>` imports to `radix-ui` (the one package of the web, in the root `catalog`); the
 * `@radix-ui/react-<name>` packages shadcn put in the web's `package.json` for them are taken out again. A
 * `src/shared/lib/utils.ts` that shadcn made is removed: `cn` is `src/shared/lib/classes/cn.ts` (`components.json`
 * `aliases.utils`), the `cn` package configured with the scales of tokens.css. Exit codes: shadcn's own.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { field, isRecord } from "./lib/jsonc.ts";

const WEB = resolve(import.meta.dirname, "../apps/web");
const SRC = join(WEB, "src");

/** Where an item's own target directories go, and the import prefix each becomes. */
const MOVES = [
  { from: "components/custom", to: "shared/ui/avara" },
  { from: "components/ui", to: "shared/ui" },
  { from: "lib", to: "shared/lib/avara" },
] as const;

const pascal = (name: string): string =>
  name
    .split("-")
    .map((word) => `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`)
    .join("");

const RADIX_IMPORT =
  /^import (\*\s+as\s+(\w+)|\{([^}]+)\}) from ["']@radix-ui\/react-([a-z-]+)["'];?\n/gm;

/**
 * The `@radix-ui/react-<name>` imports of an item as the one `radix-ui` package writes them (each part is a namespace
 * of it): `import * as P from "@radix-ui/react-dialog"` is `import { Dialog as P } from "radix-ui"`, and `import { Slot }
 * from "@radix-ui/react-slot"` is `import { Slot as SlotPrimitive } from "radix-ui"` with the uses `SlotPrimitive.Slot`.
 * The imports of a file are one line, at the place of its first.
 */
export const radixImports = (text: string): string => {
  const names: Array<string> = [];
  const parts: Array<[string, string]> = [];
  let first = -1;
  const rest = text.replace(RADIX_IMPORT, (_line, _form, star, named, pkg, offset: number) => {
    if (first < 0) first = offset;
    const group = pascal(pkg);
    if (star !== undefined) {
      names.push(`${group} as ${star}`);
    } else {
      names.push(`${group} as ${group}Primitive`);
      for (const part of named.split(",").map((each: string) => each.trim()))
        if (part !== "") parts.push([part, `${group}Primitive`]);
    }
    return "";
  });
  if (first < 0) return text;
  const body = parts.reduce(
    (out, [part, group]) =>
      out.replace(new RegExp(`(?<![\\w.])${part}(?![\\w])`, "g"), `${group}.${part}`),
    `${rest.slice(first)}`,
  );
  return `${rest.slice(0, first)}import { ${names.join(", ")} } from "radix-ui";\n${body}`;
};

/**
 * The web's `package.json` without the `@radix-ui/react-<name>` packages shadcn adds for an item: its imports are
 * `radix-ui`'s once placed, and that one package is in the root `catalog`. Anything else is left as it is.
 */
export const withoutRadixParts = (manifest: string): string => {
  const json: unknown = JSON.parse(manifest);
  const deps = field(json, "dependencies");
  if (!isRecord(deps)) return manifest;
  const parts = Object.keys(deps).filter((name) => name.startsWith("@radix-ui/react-"));
  if (parts.length === 0) return manifest;
  for (const name of parts) delete deps[name];
  return `${JSON.stringify(json, null, 2)}\n`;
};

const filesUnder = (dir: string): ReadonlyArray<string> =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
    : [];

function place(): ReadonlyArray<string> {
  const placed: Array<string> = [];
  for (const move of MOVES) {
    const fromDir = join(SRC, move.from);
    for (const file of filesUnder(fromDir)) {
      const target = join(SRC, move.to, relative(fromDir, file));
      if (existsSync(target)) console.log(`replaced ${relative(WEB, target)}`);
      mkdirSync(dirname(target), { recursive: true });
      renameSync(file, target);
      placed.push(target);
    }
  }
  for (const file of placed) {
    const text = MOVES.reduce(
      (out, move) => out.replaceAll(`"~/${move.from}/`, `"~/${move.to}/`),
      radixImports(readFileSync(file, "utf8")),
    );
    writeFileSync(file, text);
  }
  for (const dir of ["components", "lib"]) {
    const path = join(SRC, dir);
    if (existsSync(path) && filesUnder(path).length === 0) rmSync(path, { recursive: true });
  }
  return placed;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.filter((arg) => !arg.startsWith("-")).length === 0) {
    console.error("usage: bun run ui:add <item…> [--dry-run]");
    process.exit(2);
  }
  const utils = join(SRC, "shared/lib/utils.ts");
  const hadUtils = existsSync(utils);
  const add = spawnSync(
    "bunx",
    ["shadcn", "add", ...args, ...(args.includes("--dry-run") ? [] : ["--yes"])],
    {
      cwd: WEB,
      stdio: "inherit",
    },
  );
  if (add.status !== 0 || args.includes("--dry-run")) process.exit(add.status ?? 1);
  if (!hadUtils && existsSync(utils)) rmSync(utils);
  const placed = place();
  const manifest = join(WEB, "package.json");
  const before = readFileSync(manifest, "utf8");
  const after = withoutRadixParts(before);
  if (after !== before) {
    writeFileSync(manifest, after);
    spawnSync("bun", ["install"], { cwd: WEB, stdio: "inherit" });
  }
  if (placed.length > 0) {
    console.log(`\nplaced:\n${placed.map((file) => `  ${relative(WEB, file)}`).join("\n")}`);
    spawnSync("bunx", ["vp", "fmt", ...placed], { cwd: WEB, stdio: "inherit" });
  }
}
