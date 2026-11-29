// @vitest-environment jsdom
/**
 * `enqueue` with a limit (`shared/outbox/outbox.ts`): a write the store does not keep in time is given up, and no row of
 * it is made when the store answers after. Here the store is a database another window of the app keeps a transaction
 * going on, so the write's own transaction is made and waits for its turn.
 */
import { afterEach, describe, expect, test } from "vite-plus/test";
// before the store: dexie reads the page's IndexedDB when it is first imported, and the support puts a fake one in the page
import { deviceOf, emptyDevice, rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import { closeDeviceStore, openDeviceStore, StoreSilent } from "~/shared/outbox/db.ts";
import { enqueue } from "~/shared/outbox/outbox.ts";
import { todayOf } from "~/shared/lib/dates.ts";

const today = todayOf();
import { distinctDay } from "./support/distinct-day.ts";

const input = { id: today, text: "다른 창이 붙잡은 저장소에 적은 한 줄", today };

afterEach(async () => {
  closeDeviceStore();
  await emptyDevice();
});

describe("app.offline.19: a write that waits behind another window's transaction", () => {
  test("app.offline.19: is given up at the limit, and the row is not made when the other window lets go", async () => {
    openDeviceStore(SEED_OWNER);
    // another window of the app keeps a transaction on the outbox going: it asks again for as long as it is not let go
    const other = deviceOf(SEED_OWNER);
    await other.open();
    let letGo = false;
    const holding = other.transaction("rw", other.outbox, async () => {
      while (!letGo) await other.outbox.count();
    });

    await expect(enqueue(SEED_OWNER, "days.line", input, undefined, 50)).rejects.toBeInstanceOf(
      StoreSilent,
    );
    letGo = true;
    await holding;
    expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toEqual([]);
  });

  test("app.offline.19: a store that answers in time keeps the row, with or without a limit", async () => {
    openDeviceStore(SEED_OWNER);
    const kept = await enqueue(SEED_OWNER, "days.line", input, undefined, 5000);
    const without = await enqueue(SEED_OWNER, "days.line", { ...input, id: distinctDay("other") });
    expect(kept.seq).toBeDefined();
    expect(without.seq).toBeGreaterThan(kept.seq ?? 0);
    expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toHaveLength(2);
  });
});
