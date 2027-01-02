// @vitest-environment jsdom
/**
 * An original the device keeps with no place beside it: it is never let go in silence. When it cannot be made small after
 * a restart either, its day and the app bar have a failure to say, and another try has the original to make it from.
 */
import { beforeEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { serverIs, useApp } from "./support/dom.tsx";
import { launch, OWNER, today, WITHIN } from "./support/photo-line.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));

useApp();
beforeEach(() => {
  reduce.next.mockReset();
  reduce.next.mockRejectedValue(new Error("the worker died"));
});

type Launched = Awaited<ReturnType<typeof launch>>;

/** The version before places: the original alone. */
const olderBuild = async ({ store }: Launched): Promise<void> => {
  const id = newId("pho");
  const data = new TextEncoder().encode("a").buffer as ArrayBuffer;
  await store.photoIntake.add({
    id,
    input: { id, day: today, today },
    file: { data, type: "image/jpeg" },
  });
};

/** A pick on a device that takes the original and no place, neither as it is picked nor as it fails. */
const refusedPlace = async ({ outbox }: Launched): Promise<void> => {
  const refusals = (["add", "put"] as const).map((way) => {
    const real = IDBObjectStore.prototype[way];
    return vi.spyOn(IDBObjectStore.prototype, way).mockImplementation(function (
      this: IDBObjectStore,
      ...asked
    ) {
      if (this.name === "photoSlots")
        throw new DOMException("the storage is full", "QuotaExceededError");
      return real.apply(this, asked);
    });
  });
  try {
    await outbox.pickPhotoIntake(
      OWNER,
      {
        date: { day: today, today },
        photos: [{ id: newId("pho"), file: new File(["a"], "a.jpg", { type: "image/jpeg" }) }],
        known: [],
      },
      WITHIN,
      new AbortController().signal,
      { onLine: () => undefined, unkept: () => undefined, detached: () => undefined },
    );
  } finally {
    for (const refusal of refusals) refusal.mockRestore();
  }
};

test.each([
  ["left by the version before places", olderBuild],
  ["of a pick whose place the device did not take", refusedPlace],
])(
  "record.photo.27 record.photo-status.40: an original %s, not made small after a restart, is a failure with another try",
  async (_, leave) => {
    serverIs({ empty: true });
    const before = await launch();
    await leave(before);
    const [original] = await before.store.photoIntake.toCollection().primaryKeys();
    expect(original).toBeDefined();
    expect(await before.store.photoSlots.count()).toBe(0);

    const { store, outbox } = await launch();
    await outbox.warmDeviceRows(OWNER);
    onTestFinished(outbox.watchPhotoSlots(OWNER));
    await outbox.resumePhotoIntake(
      OWNER,
      WITHIN,
      new AbortController().signal,
      () => undefined,
      () => undefined,
    );
    // dynamic on purpose: the module of the second launch
    const { failuresOf } = await import("~/shared/outbox/photo-status.ts");
    const facts = () => outbox.photoFactsOf(OWNER);
    const failed = { kind: "failed", why: "other", retryable: true };
    await vi.waitFor(() =>
      expect(outbox.placesOfDay(facts(), today)).toMatchObject([{ id: original, status: failed }]),
    );
    expect(failuresOf(facts())).toMatchObject([{ id: original, date: today }]);
    expect(await store.photoIntake.toCollection().primaryKeys()).toEqual([original]);
  },
);
