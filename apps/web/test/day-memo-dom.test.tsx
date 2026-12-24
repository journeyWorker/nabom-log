// @vitest-environment jsdom
/** The memo of the day: written where it stands, on a day ahead too, given back once emptied, and never written over when it could not be read. */
import { fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatFullDate, todayOf } from "~/shared/lib/dates.ts";
import { ok } from "../mocks/envelope.ts";
import { untilAtServer } from "./support/at-server.ts";
import { scenario } from "./support/day-world.ts";
import {
  cutConnection,
  goOffline,
  goOnline,
  goTo,
  mockState,
  openApp,
  screen,
  serverIs,
  serverUses,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const tomorrow = addDays(today, 1);

const memoOf = (day: string) => mockState().record.days.find((each) => each.day === day)?.memo;
const field = (day: string) =>
  screen.findByRole<HTMLTextAreaElement>("textbox", {
    name: m.day_memo_name({ date: formatFullDate(day) }),
  });
const todayHas = (memo: string) =>
  serverIs({
    empty: true,
    seed: (state) => {
      state.record.days = [{ day: today, memo }];
    },
  });

scenario(
  "record.memo.05",
  "a memo written on a day ahead is there when the app is opened again",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(`/day/${tomorrow}`);
    await user.type(await field(tomorrow), "챙길 것{Enter}우산");
    await user.tab();
    await untilAtServer(() => memoOf(tomorrow) === "챙길 것\n우산");
    await openApp(`/day/${tomorrow}`);
    expect((await field(tomorrow)).value).toBe("챙길 것\n우산");
  },
);

scenario(
  "record.memo.06",
  "a memo emptied and left is gone, and the undo gives it back to its own day from another one",
  async () => {
    todayHas("남겨 둔 글");
    const { user } = await openApp(`/day/${today}`);
    await user.clear(await field(today));
    await user.tab();
    await screen.findByText(m.day_memo_cleared());
    await untilAtServer(() => memoOf(today) === undefined);
    await goTo(`/day/${tomorrow}`);
    expect((await field(tomorrow)).value).toBe("");
    await user.click(screen.getByRole("button", { name: m.common_undo() }));
    await untilAtServer(() => memoOf(today) === "남겨 둔 글");
    expect(memoOf(tomorrow)).toBeUndefined();
  },
);

scenario(
  "record.memo.07",
  "a day whose record cannot be read has no field to write over its memo, and the retry brings the memo",
  async () => {
    todayHas("읽지 못한 글");
    let fails = true;
    serverUses(http.get(`*/v1/days/${today}`, () => (fails ? HttpResponse.error() : undefined)));
    const { user } = await openApp(`/day/${today}`);
    await screen.findByText(m.day_memo_unread(), {}, { timeout: 8000 });
    const name = m.day_memo_name({ date: formatFullDate(today) });
    expect(screen.queryByRole("textbox", { name })).toBeNull();
    fails = false;
    await user.click(screen.getByRole("button", { name: m.common_retry() }));
    await waitFor(async () => expect((await field(today)).value).toBe("읽지 못한 글"));
    expect(await waitingWrites()).toEqual([]);
    expect(memoOf(today)).toBe("읽지 못한 글");
    // the button that asked is gone: whoever pressed it by a key or a reader is at the memo, and no keyboard comes up
    expect(document.activeElement).toBe(screen.getByRole("group", { name }));
  },
);

scenario(
  "record.memo.10",
  "a memo changed with no connection and sent from another day is not drawn as it was before, though the day is not read again",
  async () => {
    todayHas("처음 글");
    const { user } = await openApp(`/day/${today}`);
    await waitFor(async () => expect((await field(today)).value).toBe("처음 글"));
    goOffline();
    await user.type(await field(today), " 더");
    await user.tab();
    await goTo(`/day/${addDays(today, 3)}`);
    goOnline();
    await untilAtServer(() => memoOf(today) === "처음 글 더");
    await untilReadsHaveLanded();
    cutConnection();
    await goTo(`/day/${today}`);
    expect((await field(today)).value).toBe("처음 글 더");
  },
);

scenario(
  "record.memo.12",
  "a memo another device wrote after this one is drawn once the day is read again, whatever other days and lists are old",
  async () => {
    // a day that was seen and is not opened again: its read stays older than the memo written after it
    todayHas("처음 글");
    const { user } = await openApp(`/day/${addDays(today, 3)}`);
    await untilReadsHaveLanded();
    await goTo(`/day/${today}`);
    await waitFor(async () => expect((await field(today)).value).toBe("처음 글"));
    await user.type(await field(today), " 더");
    await user.tab();
    await untilAtServer(() => memoOf(today) === "처음 글 더");
    await untilReadsHaveLanded();
    await goTo(`/day/${tomorrow}`);
    serverUses(
      http.get(`*/v1/days/${today}`, () => ok({ day: today, memo: "다른 기기에서 고친 글" })),
    );
    // the open launch's own: as if the read had grown old while the other day was open
    const { queryClient } = await import("~/app/query-client.ts");
    await queryClient.invalidateQueries({ queryKey: ["days.get"], refetchType: "none" });
    await goTo(`/day/${today}`);
    await waitFor(async () => expect((await field(today)).value).toBe("다른 기기에서 고친 글"));
  },
);

scenario(
  "record.memo.14",
  "a press elsewhere in a full memo while a syllable is put together takes out that syllable and no letter that was there",
  async () => {
    const full = `${"가".repeat(1000)}${"나".repeat(1000)}`;
    todayHas(full);
    await openApp(`/day/${today}`);
    await waitFor(async () => expect((await field(today)).value).toBe(full));
    const memo = await field(today);
    memo.focus();
    fireEvent.compositionStart(memo);
    // the browser's own way past `maxLength`: the value and the caret are there before the event
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      memo,
      `${full.slice(0, 1000)}한${full.slice(1000)}`,
    );
    memo.setSelectionRange(1001, 1001);
    fireEvent.input(memo);
    expect(memo.value).toHaveLength(2001);
    memo.setSelectionRange(1501, 1501);
    fireEvent.compositionEnd(memo);
    await waitFor(() => expect(memo.value).toBe(full));
    expect(memo.selectionEnd).toBe(1500);
  },
);
