// @vitest-environment jsdom
/**
 * The autosaved text when the write takes its time or fails (the architecture audit's arch-28): the text typed while the
 * last one was being kept is not lost with the draft of the last one, and a text the device could not keep is on the
 * device as a draft at once, not only in memory. The device's draft rows and the write are spies here: the order of what
 * the hook asks of them is the matter.
 */
import { act, renderHook } from "@testing-library/react";
import { Duration } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import "./support/dom-env.ts";

const drafts = vi.hoisted(() => ({
  save: vi.fn(async () => undefined),
  clear: vi.fn(async () => undefined),
  load: vi.fn(async () => undefined),
}));
/* the memo's writes the server has applied, as `textOfWrite` reads them */
const server = vi.hoisted(() => ({ applied: [] as Array<{ key: string; text: string }> }));

vi.mock("~/shared/auth/index.ts", () => ({ useViewer: () => ({ data: { id: "usr_a" } }) }));
vi.mock("~/shared/outbox/index.ts", () => ({
  saveDraft: drafts.save,
  keepSessionDraft: vi.fn(),
  clearDraft: drafts.clear,
  loadDraft: drafts.load,
  textOfWrite: (write: unknown) => write,
  useSettlingRows: () => server.applied,
}));

import { SAVE_AFTER, useAutosavedText } from "~/entities/day-record/model/use-autosave.ts";

beforeEach(() => {
  vi.useFakeTimers();
  drafts.save.mockClear();
  drafts.clear.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  server.applied = [];
});

const field = (save: (text: string) => Promise<boolean>) =>
  renderHook(() =>
    useAutosavedText({ held: undefined, save, max: 100, draftKey: "line:2026-11-29" }),
  );

test.each(["line", "diary"])("%s: fast typing only writes the last draft", async (kind) => {
  const { result } = renderHook(() =>
    useAutosavedText({
      held: undefined,
      save: async () => false,
      max: 10_000,
      draftKey: `${kind}:2026-11-29`,
    }),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  for (let length = 1; length <= 32; length++)
    act(() => result.current.onChange("글".repeat(length)));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(drafts.save).toHaveBeenCalledTimes(1);
  expect(drafts.save).toHaveBeenLastCalledWith("usr_a", `${kind}:2026-11-29`, "글".repeat(32));
});

test("a slow draft write is followed by only the latest waiting text", async () => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  drafts.save.mockImplementationOnce(() => promise);
  const { result } = field(async () => false);
  act(() => result.current.onChange("A"));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  act(() => result.current.onChange("AB"));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  act(() => result.current.onChange("ABC"));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(drafts.save).toHaveBeenCalledTimes(1);
  await act(async () => resolve(undefined));
  expect(drafts.save).toHaveBeenCalledTimes(2);
  expect(drafts.save).toHaveBeenLastCalledWith("usr_a", "line:2026-11-29", "ABC");
});

describe("app.offline.47: the draft of a text that was typed while the last was being kept", () => {
  test("app.offline.47: the write of A finishes after B was typed: the draft of B is not cleared with A's", async () => {
    const { promise: kept, resolve } = Promise.withResolvers<boolean>();
    const save = vi.fn((text: string) => (text === "A" ? kept : Promise.resolve(true)));
    const { result } = field(save);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    act(() => result.current.onChange("A"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Duration.toMillis(SAVE_AFTER));
    });
    expect(save).toHaveBeenCalledWith("A");
    // B's draft is kept after the shorter draft delay, before its outbox save starts.
    act(() => result.current.onChange("AB"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(drafts.save).toHaveBeenLastCalledWith("usr_a", "line:2026-11-29", "AB");
    drafts.clear.mockClear();
    await act(async () => {
      resolve(true);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(drafts.clear).not.toHaveBeenCalled();
  });

  test("app.offline.47: leaving immediately keeps the draft even when the outbox cannot keep the write", async () => {
    const save = vi.fn(async () => false);
    const { result, unmount } = field(save);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    act(() => result.current.onChange("남은 글"));
    unmount();
    expect(drafts.save).toHaveBeenCalledWith("usr_a", "line:2026-11-29", "남은 글");
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledWith("남은 글");
    expect(drafts.clear).not.toHaveBeenCalled();
  });
});

test("record.memo.11: a memo this device has sent, or typed and took back, gives way to what another device writes", async () => {
  const memo = { save: async () => true, max: 100, draftKey: "memo:2026-11-29", follows: true };
  const { result, rerender } = renderHook(
    ({ held }: { readonly held: string }) => useAutosavedText({ ...memo, held }),
    { initialProps: { held: "처음" } },
  );
  const rest = () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(Duration.toMillis(SAVE_AFTER));
    });
  await rest();
  act(() => result.current.onChange("처음 글"));
  rerender({ held: "아직 모르는 글" });
  expect(result.current.text).toBe("처음 글");
  await rest();
  server.applied = [{ key: memo.draftKey, text: "처음 글" }];
  rerender({ held: "처음 글" });
  rerender({ held: "다른 기기의 글" });
  expect(result.current.text).toBe("다른 기기의 글");
  act(() => result.current.onChange("다른 기기의 글!"));
  act(() => result.current.onChange("다른 기기의 글"));
  await rest();
  rerender({ held: "그다음 글" });
  expect(result.current.text).toBe("그다음 글");
});
