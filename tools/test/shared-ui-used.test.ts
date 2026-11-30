/**
 * One part for one job (avara-redesign F12, stage 4): a part `shared/ui` gives that nothing in the web app uses besides
 * its own file is caught by `shared-ui-used`; one used by a screen, or by another part built on it, is not, and the
 * gallery that shows every part does not keep one alive. `bun run check:arch` asks it of the real tree.
 */
import { resolve } from "node:path";
import { describe, expect, test } from "vite-plus/test";
import { sharedUiUsed } from "../arch-check/rules-shared-ui.ts";
import type { SourceFile } from "../arch-check/source.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const file = (path: string, text: string): SourceFile =>
  ({ path, text, program: { type: "Program", start: 0, end: 0 } }) as unknown as SourceFile;

const BARREL = file(
  "apps/web/src/shared/ui/index.ts",
  'export { Used } from "./used.tsx";\nexport { Built } from "./built.tsx";\nexport { Left } from "./left.tsx";\n',
);

describe("app.design.89: a part nothing uses is caught", () => {
  test("app.design.89: a part used only by its own file and the gallery fails; one a screen or another part uses passes", () => {
    const found = sharedUiUsed.run(
      [
        BARREL,
        file("apps/web/src/shared/ui/used.tsx", "export const Used = 1;"),
        file("apps/web/src/shared/ui/built.tsx", "export const Built = 1;"),
        file("apps/web/src/shared/ui/round.tsx", "import { Built } from './built.tsx';"),
        file("apps/web/src/shared/ui/left.tsx", "export const Left = 1;"),
        file(
          "apps/web/src/pages/settings/ui/page.tsx",
          "import { Used } from '~/shared/ui/index.ts';",
        ),
        file(
          "apps/web/src/pages/gallery/ui/all.tsx",
          "import { Left } from '~/shared/ui/index.ts';",
        ),
      ],
      { root: ROOT },
    );
    expect(found.map((each) => each.message)).toEqual([
      "Left is used by nothing but its own file: delete it (one part for one job)",
    ]);
    expect(found[0]?.line).toBe(3);
  });
});
