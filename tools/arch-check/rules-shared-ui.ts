/**
 * shared-ui-used: every part `shared/ui` gives (its `index.ts` and those of its folders: `motion`, `art`) is used somewhere in the web app besides
 * the file that defines it: by a screen, or by another part that builds on it (`RoundCheck` on `Checkbox`). The gallery,
 * which shows every part, does not count. A part nothing uses any more is deleted with the change that left it
 * (avara-redesign stage 4: one part for one job, no old part kept).
 */
import type { ArchRule, Violation } from "./rule.ts";
import { lineOf } from "./source.ts";

const BARREL = /^apps\/web\/src\/shared\/ui\/(?:[^/]+\/)?index\.ts$/;
const USERS = /^apps\/web\/src\/(?!pages\/gallery\/)/;

export const sharedUiUsed: ArchRule = {
  id: "shared-ui-used",
  run: (sources) => {
    const users = sources.filter((file) => USERS.test(file.path) && !BARREL.test(file.path));
    return sources
      .filter((file) => BARREL.test(file.path))
      .flatMap((barrel): ReadonlyArray<Violation> =>
        [...barrel.text.matchAll(/export\s*\{([^}]*)\}/g)].flatMap((block) =>
          (block[1] ?? "")
            .split(",")
            .map((name) => name.trim())
            .filter((name) => name !== "" && !name.startsWith("type "))
            .filter(
              (name) =>
                users.filter((file) => new RegExp(`\\b${name}\\b`).test(file.text)).length < 2,
            )
            .map((name) => ({
              rule: "shared-ui-used",
              path: barrel.path,
              line: lineOf(barrel.text, (block.index ?? 0) + block[0].indexOf(name)),
              message: `${name} is used by nothing but its own file: delete it (one part for one job)`,
            })),
        ),
      );
  },
};
