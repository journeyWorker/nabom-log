import { defineProductSetup, setup } from "@nabom/contract";
import { expect, test } from "vite-plus/test";
import { buildTool } from "../src/tool.ts";

test("app.plugins.01: without the plugin in the setup the CLI has no command for it", () => {
  const smaller = buildTool(defineProductSetup({ account: {}, app: {} }));
  const full = buildTool(setup);
  expect(full.catalog("cli").operations.has("trial-item.list")).toBe(true);
  expect(smaller.catalog("cli").operations.has("trial-item.list")).toBe(false);
  expect(smaller.catalog("cli").operations.has("status")).toBe(true);
  expect(JSON.stringify(smaller.catalog("cli").tree)).not.toContain("trial-item");
});
