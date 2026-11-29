// @vitest-environment jsdom
/**
 * The autosaved text when the write takes its time or fails (the architecture audit's arch-28): the text typed while the
 * last one was being kept is not lost with the draft of the last one, and a text the device could not keep is on the
 * device as a draft at once, not only in memory. The device's draft rows and the write are spies here: the order of what
 * the hook asks of them is the matter.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import "./support/dom-env.ts";

const drafts = vi.hoisted(() => ({
  save: vi.fn(async () => undefined),
  clear: vi.fn(async () => undefined),
  load: vi.fn(async () => undefined),
}));

vi.mock("~/shared/auth/index.ts", () => ({ useViewer: () => ({ data: { id: "usr_a" } }) }));
vi.mock("~/shared/outbox/index.ts", () => ({
  saveDraft: drafts.save,
  clearDraft: drafts.clear,
  loadDraft: drafts.load,
}));

import { SAVE_AFTER_MS, useAutosavedText } from "~/entities/day-record/model/use-autosave.ts";

beforeEach(() => {
  vi.useFakeTimers();
  drafts.save.mockClear();
  drafts.clear.mockClear();
});
afterEach(() => void vi.useRealTimers());

const field = (save: (text: string) => Promise<boolean>) =>
  renderHook(() =>
    useAutosavedText({ held: undefined, save, max: 100, draftKey: "line:2026-11-29" }),
  );

describe("app.offline.47: the draft of a text that was typed while the last was being kept", () => {
  test("app.offline.47: the write of A finishes after B was typed: the draft of B is not cleared with A's", async () => {
    const { promise: kept, resolve } = Promise.withResolvers<boolean>();
    const save = vi.fn((text: string) => (text === "A" ? kept : Promise.resolve(true)));
    const { result } = field(save);
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    act(() => result.current.onChange("A"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS)));
    expect(save).toHaveBeenCalledWith("A");
    // B is typed while A is being kept, and its draft is written at the pause
    act(() => result.current.onChange("AB"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(400)));
    expect(drafts.save).toHaveBeenLastCalledWith("usr_a", "line:2026-11-29", "AB");
    drafts.clear.mockClear();
    await act(async () => {
      resolve(true);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(drafts.clear).not.toHaveBeenCalled();
  });

  test("app.offline.47: a text the device could not keep, saved as the screen is left before its draft was written, is a draft at once", async () => {
    const save = vi.fn(async () => false);
    const { result, unmount } = field(save);
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    act(() => result.current.onChange("남은 글"));
    drafts.save.mockClear();
    // the screen is left within the 300ms the draft waits: the flush cleared that timer and the write is not kept
    unmount();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledWith("남은 글");
    expect(drafts.save).toHaveBeenCalledWith("usr_a", "line:2026-11-29", "남은 글");
  });
});
