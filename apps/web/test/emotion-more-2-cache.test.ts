import { describe, expect, test } from "vite-plus/test";
import { CACHE_VERSION, verdictOf } from "~/shared/auth/persist.ts";

const NOW = Date.UTC(2026, 11, 3);

describe("emotion-more-2 F6: the reads a device kept before contract 13", () => {
  test("record.emotions.37: the device's copy of its reads is of contract 13, and a copy of 12 is dropped and read again", () => {
    expect(CACHE_VERSION).toBe("13");
    const kept = (version: string) =>
      verdictOf({
        meta: { owner: "usr_a", version, openedAt: NOW - 1000 },
        viewer: "usr_a",
        now: NOW,
        waiting: true,
      });
    expect(kept("12")).toBe("drop");
    expect(kept("13")).toBe("restore");
  });
});
