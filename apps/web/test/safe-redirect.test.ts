import { describe, expect, test } from "vite-plus/test";
import { safeRedirect } from "~/shared/auth/index.ts";

describe("where a login may send a person: an address of this app, and only that", () => {
  test.each([
    "/",
    "/routines",
    "/feedback",
    "/day/2026-11-26/items/itm_a",
    "/day/2026-10-03",
    "/day/2026-11-26/items/abc?x=1#top",
  ])("%s is kept", (path) => {
    expect(safeRedirect(path)).toBe(path);
  });

  test.each([
    "//evil.example",
    "//evil.example/path",
    "https://evil.example",
    "http://evil.example/",
    "javascript:alert(1)",
    "evil.example",
    "routines",
    "",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "\\\\evil.example",
    "/login",
    "/login/denied",
    "/login/revoked?redirect=%2Froutines",
  ])("%j is refused", (path) => {
    expect(safeRedirect(path)).toBeUndefined();
  });

  test.each([undefined, null, 5, {}, ["/routines"]])(
    "a value that is not text (%j) is refused",
    (value) => {
      expect(safeRedirect(value)).toBeUndefined();
    },
  );
});
