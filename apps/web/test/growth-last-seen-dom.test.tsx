// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { openApp, screen, serverDoes, settle, useApp, waitFor, within } from "./support/dom.tsx";
import { openStatus } from "./support/status.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { deviceOf } from "./support/device-store.ts";

useApp();

const CLIENT_KEY = "nabom-query-cache";

/** What the device kept, less the reads named `operation`: a closed app that never read them. */
const forgetRead = async (operation: string): Promise<void> => {
  const row = await deviceOf().queryCache.get(CLIENT_KEY);
  if (row === undefined) throw new Error("the device kept no reads");
  const kept = JSON.parse(row.value) as {
    clientState: { queries: Array<{ queryKey: ReadonlyArray<unknown> }> };
  };
  kept.clientState.queries = kept.clientState.queries.filter(
    (query) => query.queryKey[0] !== operation,
  );
  await deviceOf().queryCache.put({ key: CLIENT_KEY, value: JSON.stringify(kept) });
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
    await waitFor(async () => expect(await deviceOf().queryCache.get(CLIENT_KEY)).toBeTruthy(), {
      timeout: 4000,
    });
    await settle(1500);
    await forgetRead("rest-periods.list");
    serverDoes("offline");
    const { user } = await openApp(`/growth?m=${monthOf(todayOf())}`);
    await keepReads();
    await screen.findByText(m.growth_card_plans());
    await settle(800);
    expect(screen.queryByText(m.growth_card_load_title())).toBeNull();
    const sheet = await openStatus(user, m.sync_offline());
    expect(within(sheet).getAllByText(m.sync_last_seen())).toHaveLength(1);
  });
});
