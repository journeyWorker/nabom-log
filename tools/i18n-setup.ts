/** Vitest's global setup: the screens import the message functions Paraglide compiles from `apps/web/messages`, so the tests compile them first. */
import { join, resolve } from "node:path";
import { compile } from "./i18n-check.ts";

export default function setup(): void {
  const problems = compile(join(resolve(import.meta.dirname, ".."), "apps/web"));
  if (problems.length > 0) throw new Error(`the messages did not compile:\n${problems.join("\n")}`);
}
