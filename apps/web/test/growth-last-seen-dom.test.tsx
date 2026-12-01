// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { openApp, screen, serverDoes, settle, useApp, waitFor, within } from "./support/dom.tsx";
import { openStatus } from "./support/status.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { deviceOf } from "./support/device-store.ts";

useApp();

/** What the device kept, less the reads named `operation`: a closed app that never read them. */
const forgetRead = async (operation: string): Promise<void> => {
  const rows = (await deviceOf().queryCache.toArray()).filter((row) => row.key.startsWith("q:"));
  if (rows.length === 0) throw new Error("the device kept no reads");
  const named = rows.filter(
    (row) =>
      (JSON.parse(row.value) as { queryKey: ReadonlyArray<unknown> }).queryKey[0] === operation,
  );
  await deviceOf().queryCache.bulkDelete(named.map((row) => row.key));
};

/** What `main.tsx` does before the first screen: the device's copy of the reads is brought back and kept. */
const keepReads = async (): Promise<void> => {
  const { restoreQueryCache } = await import("~/app/query-client.ts");
  await restoreQueryCache();
};

describe("성장 & 사진첩 opened with no connection", () => {
  test("a read that was never made does not turn the month's counts into an error: they show as last seen, said by the status slot as the other tabs say it", async () => {
    await openApp(`/growth?m=${monthOf(todayOf())}`);
    await keepReads();
    await screen.findByText(m.growth_card_plans());
    await waitFor(
      async () =>
        expect(
          (await deviceOf().queryCache.toArray()).some((row) => row.key.startsWith("q:")),
        ).toBe(true),
      { timeout: 4000 },
    );
    await settle(1500);
    await forgetRead("rest-periods.list");
    serverDoes("offline");
    const { user } = await openApp(`/growth?m=${monthOf(todayOf())}`);
    await keepReads();
    await screen.findByText(m.growth_card_plans());
    await settle(800);
    expect(screen.queryByText(m.growth_card_load_title())).toBeNull();
    // the browser says it is online and the reads do not come back: the slot says they could not be read, not that
    // there is no connection (C-14 of the 2026.12.01-1 review: a server that fails is no lost connection)
    const sheet = await openStatus(user, m.sync_unread());
    expect(within(sheet).getAllByText(m.sync_unread_last_seen())).toHaveLength(1);
  });
});
