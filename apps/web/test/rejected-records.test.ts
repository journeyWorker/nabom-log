import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { RejectedRow } from "~/shared/outbox/index.ts";
import {
  canSendAgain,
  dateOfRecord,
  kindKeyOf,
  previewOf,
  writtenTextOf,
} from "~/shared/outbox/records.ts";
import { fullReasonOf } from "~/shared/outbox/rejections.ts";

const refused = (
  operation: string,
  input: object,
  code: string,
  extra: Partial<RejectedRow> = {},
): RejectedRow => ({
  id: 1,
  owner: "usr_a",
  operation,
  input,
  code,
  message: "an english message the person must never read",
  createdAt: 0,
  ...extra,
});

describe("a refused record can be sent again only when the server will take it again", () => {
  test("a write too old for the server and a report over the day's limit", () => {
    expect(canSendAgain({ code: "OPERATION_EXPIRED" })).toBe(true);
    expect(canSendAgain({ code: "FEEDBACK_COUNT_TOO_LARGE" })).toBe(true);
  });

  test("a plan item that is gone, a conflict or an input the server cannot read only has 지우기", () => {
    for (const code of [
      "PLAN_ITEM_NOT_FOUND",
      "PLAN_ITEM_CONFLICT",
      "INPUT_INVALID",
      "STICKER_CONFLICT",
    ])
      expect(canSendAgain({ code })).toBe(false);
  });
});

describe("a refused record is told in the person's words", () => {
  test("the two that can be sent again say so; no reason shows a code or the server's message", () => {
    const codes = [
      "OPERATION_EXPIRED",
      "FEEDBACK_COUNT_TOO_LARGE",
      "PLAN_ITEM_NOT_FOUND",
      "PLAN_ITEM_CONFLICT",
      "INPUT_INVALID",
      "OPERATION_REUSED",
      "SOMETHING_NEW",
    ];
    for (const code of codes) {
      const reason = fullReasonOf(refused("plan-items.complete", { id: "itm_1" }, code));
      expect(reason).not.toMatch(/[A-Z]{3,}_[A-Z]/);
      expect(reason).not.toContain("english");
      expect(reason).toMatch(/요[.?]?$/);
    }
    expect(fullReasonOf(refused("plan-items.complete", {}, "OPERATION_EXPIRED"))).toBe(
      m.rejected_expired(),
    );
    expect(fullReasonOf(refused("feedback-reports.create", {}, "FEEDBACK_COUNT_TOO_LARGE"))).toBe(
      m.rejected_daily_limit(),
    );
  });

  test("a diary the server refused says what to do with its text; a clock too far ahead says so", () => {
    expect(
      fullReasonOf(refused("days.diary", { id: "2026-11-26", text: "x" }, "INPUT_INVALID")),
    ).toBe(m.rejected_text_invalid());
    expect(
      fullReasonOf(refused("plan-items.create", {}, "INPUT_INVALID", { field: "Idempotency-Key" })),
    ).toBe(m.rejected_clock());
  });
});

describe("what a record shows of itself", () => {
  test("the kind is the person's word for it; the day is the one it names", () => {
    expect(kindKeyOf("days.diary")()).toBe("일기 쓰기");
    expect(kindKeyOf("plan-items.complete")()).toBe("함으로 바꾸기");
    expect(kindKeyOf("photos.attach")()).toBe("사진 붙이기");
    expect(dateOfRecord({ operation: "days.line", input: { id: "2026-11-26" } })).toBe(
      "2026-11-26",
    );
    expect(
      dateOfRecord({
        operation: "plan-items.create",
        input: { placement: { kind: "date", on: "2026-11-27" } },
      }),
    ).toBe("2026-11-27");
    expect(
      dateOfRecord({
        operation: "plan-items.create",
        input: { placement: { kind: "someday" } },
      }),
    ).toBeUndefined();
  });

  test("a diary shows its first two lines, a line its first one; the whole text stays for copying", () => {
    const diary = "첫째 줄\n\n둘째 줄\n셋째 줄";
    expect(previewOf("days.diary", diary)).toBe("첫째 줄\n둘째 줄");
    expect(previewOf("days.line", "한 줄\n두 줄")).toBe("한 줄");
    expect(writtenTextOf({ operation: "days.diary", input: { id: "d", text: diary } })).toBe(diary);
    expect(
      writtenTextOf({ operation: "plan-items.create", input: { title: "x" } }),
    ).toBeUndefined();
  });
});
