// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  keptReadsAreOld,
  openApp,
  screen,
  serverDoes,
  theDay,
  useApp,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";
import { todayCell } from "./support/flows.tsx";
import { openStatus } from "./support/status.ts";

useApp();

const TITLE = "방 정리";

/** The calendar seen with a connection, kept by the device, the app closed, and time gone by: the next open asks the server again. */
const seenLongAgo = async (): Promise<string> => {
  const { user } = await openApp(`/day/${todayOf()}`);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  const cell = (await todayCell()).getAttribute("aria-label") ?? "";
  await waitUntilSaved(TITLE);
  await keptReadsAreOld();
  return cell;
};

/* critic C-14 of the 2026.12.01-1 review: the calendar whose read the server answered with a 500 said 연결이 없어요 while there was one */
describe("the calendar last seen says why it could not be read again", () => {
  test("the server answers the reads with a 5xx: 불러오지 못했어요, and nothing of a connection", async () => {
    const seen = await seenLongAgo();
    serverDoes("error");
    const { user } = await openApp("/calendar");
    const sheet = await openStatus(user, m.sync_unread());
    expect(within(sheet).getByText(m.sync_unread_last_seen())).toBeTruthy();
    expect(within(sheet).queryByText(m.sync_offline())).toBeNull();
    expect(within(sheet).queryByText(m.sync_last_seen())).toBeNull();
    await user.keyboard("{Escape}");
    expect((await todayCell()).getAttribute("aria-label")).toBe(seen);
  });

  test("no answer comes to the reads while the browser says it is online: 연결이 없어요", async () => {
    const seen = await seenLongAgo();
    serverDoes("offline");
    const { user } = await openApp("/calendar");
    const sheet = await openStatus(user, m.sync_offline());
    expect(within(sheet).getByText(m.sync_last_seen())).toBeTruthy();
    expect(within(sheet).queryByText(m.sync_unread_last_seen())).toBeNull();
    await user.keyboard("{Escape}");
    expect((await todayCell()).getAttribute("aria-label")).toBe(seen);
  });
});
