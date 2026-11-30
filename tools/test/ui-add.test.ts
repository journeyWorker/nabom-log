/**
 * An Avara item names its Radix parts as `@radix-ui/react-<name>`; the web has the one `radix-ui` package (brief
 * avara-redesign F12), so `bun run ui:add` writes the imports of a file it brings in as that package's.
 */
import { describe, expect, test } from "vite-plus/test";
import { radixImports, withoutRadixParts } from "../ui-add.ts";

describe("app.design.59: the Radix imports of an item are radix-ui's", () => {
  test("app.design.59: a namespace import and a named one become one radix-ui line, and the named part is used through its namespace", () => {
    const item = [
      'import * as React from "react";',
      'import * as SheetPrimitive from "@radix-ui/react-dialog";',
      "import { Slot } from '@radix-ui/react-slot';",
      'import { cn } from "cn";',
      'const Comp = asChild ? Slot : "button";',
      "",
    ].join("\n");
    expect(radixImports(item)).toBe(
      [
        'import * as React from "react";',
        'import { Dialog as SheetPrimitive, Slot as SlotPrimitive } from "radix-ui";',
        'import { cn } from "cn";',
        'const Comp = asChild ? SlotPrimitive.Slot : "button";',
        "",
      ].join("\n"),
    );
  });

  test("app.design.59: a file with no Radix import is left as it is", () => {
    const text = 'import * as React from "react";\nexport const a = React;\n';
    expect(radixImports(text)).toBe(text);
  });

  test("app.design.59: the @radix-ui/react-<name> package shadcn adds for an item leaves the web's package.json, and nothing else does", () => {
    const manifest = `${JSON.stringify(
      {
        name: "web",
        dependencies: {
          "@radix-ui/react-accordion": "^1.3.1",
          cn: "catalog:",
          "radix-ui": "catalog:",
        },
      },
      null,
      2,
    )}\n`;
    expect(JSON.parse(withoutRadixParts(manifest))).toEqual({
      name: "web",
      dependencies: { cn: "catalog:", "radix-ui": "catalog:" },
    });
    const clean = `${JSON.stringify({ name: "web", dependencies: { cn: "catalog:" } }, null, 2)}\n`;
    expect(withoutRadixParts(clean)).toBe(clean);
  });
});
