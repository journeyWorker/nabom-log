import { defineProductSetup, setup } from "@nabom/contract";
import { expect, test } from "vite-plus/test";
import { buildTool } from "../src/tool.ts";

test("app.plugins.01: without the plugin in the setup the CLI has no command for it", () => {
  const smaller = buildTool(defineProductSetup({ account: {}, app: {} }));
  const full = buildTool(setup);
  expect(full.command(["trial-item", "list"])).toBeDefined();
  expect(smaller.command(["trial-item", "list"])).toBeUndefined();
  expect(smaller.command(["status"])).toBeDefined();
  expect(JSON.stringify(smaller.tree())).not.toContain("trial-item");
});
