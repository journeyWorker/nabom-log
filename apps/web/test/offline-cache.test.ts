import { describe, expect, test } from "vite-plus/test";
import { CACHE_VERSION, verdictOf } from "~/shared/auth/persist.ts";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 26);
const meta = (patch: Partial<{ owner: string; version: string; openedAt: number }> = {}) => ({
  owner: "usr_a",
  version: CACHE_VERSION,
  openedAt: NOW - DAY,
  ...patch,
});

describe("what the device may show when the app is opened with no connection", () => {
  test("the last person's reads are shown to that person", () => {
    expect(verdictOf({ meta: meta(), viewer: "usr_a", now: NOW, waiting: false })).toBe("restore");
  });

  test("reads of another version of the contract are dropped, even with a write waiting", () => {
    expect(
      verdictOf({ meta: meta({ version: "0" }), viewer: "usr_a", now: NOW, waiting: true }),
    ).toBe("drop");
  });

  test("another person's reads, or nobody's, are never shown", () => {
    expect(verdictOf({ meta: meta(), viewer: "usr_b", now: NOW, waiting: false })).toBe("drop");
    expect(verdictOf({ meta: meta(), viewer: undefined, now: NOW, waiting: false })).toBe("drop");
    expect(verdictOf({ meta: undefined, viewer: "usr_a", now: NOW, waiting: false })).toBe("drop");
  });

  test("reads not opened for 30 days are dropped, unless a write is waiting to go", () => {
    const old = meta({ openedAt: NOW - 31 * DAY });
    expect(verdictOf({ meta: old, viewer: "usr_a", now: NOW, waiting: false })).toBe("drop");
    expect(verdictOf({ meta: old, viewer: "usr_a", now: NOW, waiting: true })).toBe("restore");
    const recent = meta({ openedAt: NOW - 29 * DAY });
    expect(verdictOf({ meta: recent, viewer: "usr_a", now: NOW, waiting: false })).toBe("restore");
  });
});
