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
 * - `src/components/ui/<f>` to `src/shared/ui/<f>`, unless the app has that file (its own Base UI one stays);
 * - `src/lib/**` to `src/shared/lib/avara/**`;
 *
 * and rewrites the `~/components/custom/`, `~/components/ui/` and `~/lib/` imports of the moved files to match. A
 * `src/shared/lib/utils.ts` that shadcn made is removed: `cn` comes from the `cn` package (`components.json`
 * `aliases.utils`). Exit codes: shadcn's own; 1 when a moved file would replace one already there.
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

const WEB = resolve(import.meta.dirname, "../apps/web");
const SRC = join(WEB, "src");

/** Where an item's own target directories go, and the import prefix each becomes. */
const MOVES = [
  { from: "components/custom", to: "shared/ui/avara", keepExisting: false },
  { from: "components/ui", to: "shared/ui", keepExisting: true },
  { from: "lib", to: "shared/lib/avara", keepExisting: false },
] as const;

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
      if (existsSync(target)) {
        if (move.keepExisting) {
          console.log(`kept the app's own ${relative(WEB, target)}`);
          rmSync(file);
          continue;
        }
        console.error(
          `${relative(WEB, target)} is already there: move ${relative(WEB, file)} by hand`,
        );
        process.exit(1);
      }
      mkdirSync(dirname(target), { recursive: true });
      renameSync(file, target);
      placed.push(target);
    }
  }
  for (const file of placed) {
    const text = MOVES.reduce(
      (out, move) => out.replaceAll(`"~/${move.from}/`, `"~/${move.to}/`),
      readFileSync(file, "utf8"),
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
  if (placed.length > 0) {
    console.log(`\nplaced:\n${placed.map((file) => `  ${relative(WEB, file)}`).join("\n")}`);
    spawnSync("bunx", ["vp", "fmt", ...placed], { cwd: WEB, stdio: "inherit" });
  }
}
