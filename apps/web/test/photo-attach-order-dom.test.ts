// @vitest-environment jsdom
/**
 * The order of a photo's place is sent with its attach: a write kept on the device with one carries it to the server,
 * whichever version of the app kept it, and one without it is sent without.
 */
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
// before the store: dexie reads the page's IndexedDB when it is first imported, and the support puts a fake one in the page
import { emptyDevice, SEED_OWNER } from "./support/device-store.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { closeDeviceStore, openDeviceStore } from "~/shared/outbox/db.ts";
import { enqueue, flush } from "~/shared/outbox/outbox.ts";

/** The bodies of the requests the server was sent. */
const sent: unknown[] = [];

beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal("fetch", async (_: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(init?.body as string));
    return new Response(JSON.stringify({ ok: true, data: null, meta: { requestId: "req_ok" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  openDeviceStore(SEED_OWNER);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  closeDeviceStore();
  await emptyDevice();
});

test("record.photo.33: an attach kept on the device is sent with the order it holds, and one that holds none without it", async () => {
  const day = todayOf();
  const order = Date.now();
  await enqueue(SEED_OWNER, "photos.attach", {
    id: "pho_00000000-0000-7000-8000-000000000001",
    day,
    today: day,
    order,
  });
  await enqueue(SEED_OWNER, "photos.attach", {
    id: "pho_00000000-0000-7000-8000-000000000002",
    day,
    today: day,
  });
  await flush(SEED_OWNER, {
    applied: () => undefined,
    rejected: () => undefined,
    stopped: () => undefined,
  });
  expect(sent).toStrictEqual([
    { day, today: day, order },
    { day, today: day },
  ]);
});
