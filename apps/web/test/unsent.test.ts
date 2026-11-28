import { describe, expect, test } from "vite-plus/test";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import { unsentAt } from "~/shared/outbox/unsent.tsx";

const row = (operation: string, input: object): OutboxRow => ({
  key: operation,
  owner: "usr_a",
  operation,
  input,
  createdAt: 0,
});

describe("what a section says while its writes wait with no connection", () => {
  const day = "2026-11-26";

  test("a sticker, a mood and a photo of the day each make their own section say it, and no other", () => {
    const rows = [row("stickers.create", { on: day }), row("days.mood", { id: day })];
    expect(unsentAt(rows, "routine", day)).toBe(true);
    expect(unsentAt(rows, "mood", day)).toBe(true);
    expect(unsentAt(rows, "photos", day)).toBe(false);
    expect(unsentAt(rows, "schedule", day)).toBe(false);
  });

  test("a write that names another day is not this day's", () => {
    const rows = [
      row("stickers.create", { on: "2026-11-25" }),
      row("photos.attach", { day: "2026-11-25" }),
    ];
    expect(unsentAt(rows, "routine", day)).toBe(false);
    expect(unsentAt(rows, "photos", day)).toBe(false);
  });
});
