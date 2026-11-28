import { describe, expect, test } from "vite-plus/test";
import { afterSignIn } from "~/pages/login/model/after-sign-in.ts";

describe("where the test sign-in goes after it: the address asked for, as the Google sign-in, and only inside this app", () => {
  test.each(["/routines", "/day/2026-11-26/items/itm_a", "/day/2026-10-03"])(
    "%s is the address asked for",
    (asked) => expect(afterSignIn(asked)).toBe(asked),
  );
  test.each([
    undefined,
    "",
    "//evil.example",
    "https://evil.example/",
    "/\\evil.example",
    "javascript:alert(1)",
    "/login",
    "evil.example",
  ])("%s goes to the calendar", (asked) => expect(afterSignIn(asked)).toBe("/"));
});
