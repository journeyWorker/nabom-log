/**
 * `bun run check:seeded`: proves every check of `bun run check` really fails. For each check it writes the files that
 * break exactly that check, runs the check, expects a non-zero exit and the rule's name in the output, and removes
 * the files again (also when the run is interrupted), all in a scratch copy of the checkout (tools/lib/scratch-checkout.ts).
 * Exit 0 = every check failed as it must.
 *
 * Checks: typecheck (the Effect language service diagnostics we gate on), lint (oxlint), fmt:check (oxfmt),
 * check:arch (every dependency-cruiser rule and every rule of tools/arch-check), check:workerd, and check itself.
 * The harness is tools/seeded/run.ts; the seeds are tools/seeded/seeds-*.ts.
 */
import { resolve } from "node:path";
import { withScratchCheckout } from "./lib/scratch-checkout.ts";
import { runSeeds } from "./seeded/run.ts";
import { ARCH_SEEDS } from "./seeded/seeds-arch.ts";
import { CHECKS_SEEDS } from "./seeded/seeds-checks.ts";
import { DEPCRUISE_SEEDS } from "./seeded/seeds-depcruise.ts";
import { STYLE_SEEDS, TSC_SEEDS } from "./seeded/seeds-tsc.ts";

export const SEEDS = [
  ...TSC_SEEDS,
  ...STYLE_SEEDS,
  ...DEPCRUISE_SEEDS,
  ...ARCH_SEEDS,
  ...CHECKS_SEEDS,
];

/**
 * The seeds write their files into the tree they run in, so they run in a scratch copy of the checkout, never in the
 * checkout itself: another process working in it (an editor, a formatter, an agent) never sees a seeded file, and the
 * run cannot overwrite or remove anything of the checkout's. `--root <dir>` runs in a tree the caller already made
 * (the copy of a test, a CI checkout that is itself disposable).
 */
if (import.meta.main) {
  const args = process.argv.slice(2);
  const rootAt = args.indexOf("--root");
  const given = rootAt === -1 ? undefined : args[rootAt + 1];
  const code =
    given === undefined
      ? await withScratchCheckout(resolve(import.meta.dirname, ".."), (root) =>
          runSeeds(SEEDS, root),
        )
      : await runSeeds(SEEDS, resolve(given));
  process.exit(code);
}
