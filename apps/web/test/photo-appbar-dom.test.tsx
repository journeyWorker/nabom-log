// @vitest-environment jsdom
/**
 * The app bar and the photos that did not get on: what it counts, where a press goes, and when a failure is told again.
 * The photos are put on the device before the app opens, as an earlier visit left them.
 */
import { act } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  goOffline,
  openApp,
  screen,
  serverIs,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { device } from "./support/dom-env.ts";
import { deviceOf } from "./support/device-store.ts";
import { attachRow, OWNER, putFiles, today } from "./support/photo-line.ts";
import { refuseReads } from "./support/photo-order.ts";
import { openStatus, said, slotButton } from "./support/status.ts";

useApp();

const photos = (count: number): string => m.sync_photo_failed({ count });
const before = (days: number): string => addDays(todayOf(), -days);

/** A photo of `day` the device could not keep. */
const unkept = async (day: string): Promise<string> => {
  const id = newId("pho");
  await deviceOf().photoSlots.add({
    id,
    day,
    order: 1,
    original: false,
    failed: "storage",
  });
  return id;
};

/** A photo of `day` the server refused. */
const refusedPhoto = async (day: string): Promise<string> => {
  const id = newId("pho");
  await putFiles(deviceOf(), id);
  await deviceOf().rejected.add({
    ...attachRow(id, 1, { input: { id, day, today: day, order: 1 } }),
    code: "PHOTO_INVALID",
    message: "x",
  });
  return id;
};

const refusedPlan = () =>
  deviceOf().rejected.add({
    owner: OWNER,
    operation: "plan-items.complete",
    input: { id: newId("itm"), today },
    code: "PLAN_ITEM_NOT_FOUND",
    message: "x",
    createdAt: Date.now(),
  });

/** Where the open app is: this launch's router. */
const place = async () => {
  // dynamic on purpose, as `openApp`'s are
  const { router } = await import("~/app/router.tsx");
  return router;
};

test("record.photo-status.14 record.photo-status.17 record.photo-status.40: a refused photo and one the device could not keep are two, and one press goes to the latest day and back", async () => {
  serverIs({ empty: true });
  await refusedPhoto(before(5));
  await unkept(before(2));
  const { user } = await openApp("/settings");
  // each is said once: the refused one is not among the refused records too
  await user.click(await slotButton(photos(2)));
  const router = await place();
  await waitFor(() => expect(router.state.location.pathname).toBe(`/day/${before(2)}`));
  expect(screen.queryByRole("dialog", { name: m.sync_status_title() })).toBeNull();
  act(() => router.history.back());
  await waitFor(() => expect(router.state.location.pathname).toBe("/settings"));
});

test("record.photo-status.15: with a refused record beside it the press opens the sheet, whose first line goes to the photo", async () => {
  serverIs({ empty: true });
  await unkept(before(2));
  await refusedPlan();
  const { user } = await openApp("/settings");
  const sheet = await openStatus(user, said(photos(1), m.sync_rejected({ count: 1 })));
  const [first] = within(sheet).getAllByRole("listitem");
  if (first === undefined) throw new Error("the sheet has no line");
  await user.click(within(first).getByRole("button", { name: new RegExp(photos(1)) }));
  const router = await place();
  await waitFor(() => expect(router.state.location.pathname).toBe(`/day/${before(2)}`));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: m.sync_status_title() })).toBeNull(),
  );
});

test("record.photo-status.16: beside the calendar the day turns to the photo's, and the calendar to its month", async () => {
  serverIs({ empty: true });
  device.wide(true);
  const day = before(40);
  await unkept(day);
  const { user } = await openApp("/calendar");
  await user.click(await slotButton(photos(1)));
  const router = await place();
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({ m: monthOf(day), d: day }),
  );
  expect(router.state.location.pathname).toBe("/calendar");
});

test("record.photo-status.17: a photo that waits for the connection is a record not yet sent, and no failure", async () => {
  serverIs({ empty: true });
  const id = newId("pho");
  await putFiles(deviceOf(), id);
  await deviceOf().outbox.add(attachRow(id, 1, { unsent: true }));
  goOffline();
  await openApp("/settings");
  await slotButton(said(m.sync_offline(), m.sync_pending({ count: 1 })));
});

describe("record.photo-status.38: what is for the server alone", () => {
  test("record.photo-status.38: a photo erased with no connection leaves nothing said of it", async () => {
    serverIs({ empty: true });
    const id = newId("pho");
    await putFiles(deviceOf(), id);
    // it may have reached the server: the erase leaves a detach on the line
    await deviceOf().outbox.add(attachRow(id, 1));
    goOffline();
    await openApp("/settings");
    await slotButton(said(m.sync_offline(), m.sync_pending({ count: 1 })));
    // dynamic on purpose: the open launch's own module
    const { erasePhoto } = await import("~/shared/outbox/index.ts");
    await act(async () => {
      await erasePhoto(OWNER, id, 5000);
    });
    expect(await deviceOf().outbox.count()).toBe(1);
    await slotButton(m.sync_offline());
  });
});

test("record.photo-status.24: a failure is read once, a new one beside it once more, and one that goes is not", async () => {
  serverIs({ empty: true });
  const first = await unkept(before(2));
  await openApp("/settings");
  await slotButton(photos(1));
  const alert = () => document.querySelector("[role=alert][data-slot=status-live]");
  const told = alert();
  expect(told?.textContent).toBe(photos(1));
  await unkept(before(3));
  await slotButton(photos(2));
  const again = alert();
  expect(again?.textContent).toBe(photos(2));
  // a new alert is what a reader reads: the same element with other words may pass unsaid
  expect(again).not.toBe(told);
  await deviceOf().photoSlots.delete(first);
  await slotButton(photos(1));
  expect(alert()).toBe(again);
});

test("record.photo-status.18: a pick that fails is told by a toast only while the large view is over the app bar, and once", async () => {
  serverIs({ empty: true });
  await openApp("/settings");
  const reads = refuseReads(["a", "b"]);
  try {
    // dynamic on purpose: the open launch's own modules
    const { photoViewerOpened, pickPhotoIntake } = await import("~/shared/outbox/index.ts");
    const pick = (...tags: ReadonlyArray<string>) =>
      act(() =>
        pickPhotoIntake(
          OWNER,
          {
            date: { day: today, today },
            photos: tags.map((tag) => ({
              id: newId("pho"),
              file: new File([tag], `${tag}.jpg`, { type: "image/jpeg" }),
            })),
            known: [],
          },
          5000,
          new AbortController().signal,
          { onLine: () => undefined, unkept: () => undefined, detached: () => undefined },
        ),
      );
    const toasts = () => document.querySelectorAll("[data-toast-region] li").length;
    await pick("a");
    await slotButton(photos(1));
    await settle(200);
    expect(toasts()).toBe(0);
    const closed = photoViewerOpened();
    await pick("a", "b");
    await screen.findByText(m.record_photo_reduce_failed({ count: 2 }));
    expect(toasts()).toBe(1);
    closed();
    await slotButton(photos(3));
  } finally {
    reads.mockRestore();
  }
});
