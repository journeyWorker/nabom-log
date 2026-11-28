// @vitest-environment jsdom
/**
 * What says the calendar is the last seen one (the status slot, and `연결이 없어 마지막으로 본 모습이에요` in its sheet) goes by itself once the
 * connection is back, even when the first read after it is lost (`shared/sync/reread.ts`): nothing has to be pressed.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  openApp,
  restoreConnection,
  screen,
  serverLosesEachReadFirst,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { seenThenCutOff, todayCell } from "./support/flows.tsx";
import { openStatus, slotIsEmpty } from "./support/status.ts";

useApp();

describe("app.offline.24: the calendar when the connection comes back", () => {
  test("app.offline.24: the status that says it is the last seen one is gone within seconds, though each read is lost the first two times", async () => {
    await seenThenCutOff("방 정리");
    const { user } = await openApp("/calendar");
    const sheet = await openStatus(user, m.sync_offline());
    expect(within(sheet).getByText(m.sync_last_seen())).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await todayCell();
    // the reads the screen holds are old (the app was open for a while with no connection) and their last try failed
    // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own
    const { queryClient } = await import("~/app/query-client.ts");
    await queryClient.invalidateQueries();

    // the connection comes back under a socket that was kept from before: a read is lost the first two times it is asked
    const lost = serverLosesEachReadFirst(2);
    restoreConnection();

    // the app asks again at 2 and 6 seconds, and the status goes with the answer; nothing is pressed
    await waitFor(() => slotIsEmpty(), { timeout: 12_000 });
    expect(lost.failed()).toBeGreaterThan(0);
    await todayCell();
  }, 25_000);
});
