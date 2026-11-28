// @vitest-environment jsdom
import { test } from "vite-plus/test";
import { openApp, settle, useApp } from "./support/dom.tsx";
useApp();
test("probe", async () => {
  await openApp(process.env["PROBE"] ?? "/feedback");
  await settle(300);
});
