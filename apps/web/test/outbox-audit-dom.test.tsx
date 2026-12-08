// @vitest-environment jsdom
/**
 * What the outbox does with the rows it cannot send as they are (the architecture audit of 2026-11-29): a row of an operation
 * this build does not know is kept and stops the line (a newer build sends it); the files of a photo leave the device when
 * the server has the attach, not when it has the upload, and a refused attach keeps them with the refused record; a row that
 * cannot be read on this device is set apart and the rows behind it go on; a failure of the device itself does not end
 * the flush as an unheard rejection.
 */
import { http } from "msw";
import { describe, expect, test, vi } from "vite-plus/test";
import { failure, ok } from "../mocks/envelope.ts";
import type { NabomDb, OutboxRow } from "~/shared/outbox/db.ts";
import { newId } from "~/shared/lib/ids.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { SEED_OWNER } from "./support/device-store.ts";
import { serverUses, useApp } from "./support/dom.tsx";

useApp();

/** The files of a photo come back from the fake IndexedDB as another realm's Blobs, which jsdom's FormData does not take: the form is the id alone (what is read of a file is the real browser's, `photo-reduce-browser`). */
vi.mock("~/shared/api/files.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  photoForm: async (id: string) => {
    const form = new FormData();
    form.set("id", id);
    return form;
  },
}));

const OWNER = SEED_OWNER;
const today = todayOf();

const told = {
  applied: [] as Array<string>,
  rejected: [] as Array<string>,
};

const hooks = {
  applied: (row: OutboxRow) => void told.applied.push(row.key),
  rejected: (row: OutboxRow) => void told.rejected.push(row.key),
  stopped: () => undefined,
};

/** This window's modules over the person's store, as a launch of the app reads them. */
const launch = async () => {
  vi.resetModules();
  told.applied.length = 0;
  told.rejected.length = 0;
  // dynamic on purpose: a window reads these modules anew (`vi.resetModules`), which a static import cannot do
  const db = await import("~/shared/outbox/db.ts");
  const outbox = await import("~/shared/outbox/outbox.ts");
  const rejected = await import("~/shared/outbox/rejected.ts");
  const telemetry = await import("~/shared/telemetry/index.ts");
  db.openDeviceStore(OWNER);
  return { store: db.deviceStore(OWNER), outbox, rejected, telemetry: telemetry.telemetry };
};

const lineRow = (text: string, id: string = today): Omit<OutboxRow, "seq"> => ({
  key: newId("key"),
  owner: OWNER,
  operation: "days.line",
  input: { id, text, today },
  createdAt: Date.now(),
});

const attachRow = (photo: string): Omit<OutboxRow, "seq"> => ({
  key: newId("key"),
  owner: OWNER,
  operation: "photos.attach",
  input: { id: photo, day: today, today },
  createdAt: Date.now(),
});

const pickPhoto = (store: NabomDb, id: string) =>
  store.photos.add({
    id,
    owner: OWNER,
    image: new Blob(["image"], { type: "image/jpeg" }),
    thumbnail: new Blob(["thumb"], { type: "image/jpeg" }),
    createdAt: Date.now(),
  });

describe("app.offline.38: a row of an operation this build does not know", () => {
  test("app.offline.38: it is kept, nothing is told as applied, and the flush stops as unsupported so a newer build sends it", async () => {
    const sent: Array<string> = [];
    serverUses(http.all("*/v1/*", ({ request }) => void sent.push(request.url)));
    const { store, outbox } = await launch();
    await store.outbox.add({
      key: newId("key"),
      owner: OWNER,
      operation: "days.something-new",
      input: { id: today },
      createdAt: Date.now(),
    });
    await store.outbox.add(lineRow("뒤에 있는 한 줄"));

    expect(await outbox.flush(OWNER, hooks)).toBe("unsupported");
    expect(told.applied).toEqual([]);
    expect(sent).toEqual([]);
    expect((await store.outbox.toArray()).map((row) => row.operation)).toEqual([
      "days.something-new",
      "days.line",
    ]);
  });
});

describe("app.offline.39: the files of a photo wait for the attach", () => {
  test("app.offline.39: a waiting photo keeps the bytes and MIME types of both files on the device", async () => {
    const { store } = await launch();
    const { keepPhoto, photoBlob } = await import("~/shared/outbox/photos.ts");
    const id = newId("pho");
    const image = new Blob([new Uint8Array([255, 0, 127])], { type: "image/jpeg" });
    const thumbnail = new Blob([new Uint8Array([128, 42])], { type: "image/webp" });
    await keepPhoto(OWNER, id, { image, thumbnail });

    const stored = await store.photos.get(id);
    expect(stored).toMatchObject({
      image: { data: await image.arrayBuffer(), type: image.type },
      thumbnail: { data: await thumbnail.arrayBuffer(), type: thumbnail.type },
    });
    if (stored === undefined) throw new Error("Waiting photo is missing");
    for (const [saved, picked] of [
      [stored.image, image],
      [stored.thumbnail, thumbnail],
    ] as const) {
      const restored = photoBlob(saved);
      expect(restored.type).toBe(picked.type);
      expect(new Uint8Array(await restored.arrayBuffer())).toEqual(
        new Uint8Array(await picked.arrayBuffer()),
      );
    }
  });

  test("app.offline.39: an upload that went up and an attach that did not reach the server leave the files on the device, and the next try attaches and lets them go", async () => {
    const photo = newId("pho");
    let attach: "unreachable" | "ok" = "unreachable";
    serverUses(
      http.post("*/v1/photos", () => ok({ id: photo })),
      http.post(`*/v1/photos/${photo}/attach`, () =>
        attach === "ok" ? ok(null) : failure({ code: "STORE_UNAVAILABLE", message: "busy" }),
      ),
    );
    const { store, outbox } = await launch();
    await pickPhoto(store, photo);
    await store.outbox.add(attachRow(photo));

    expect(await outbox.flush(OWNER, hooks)).toBe("unreachable");
    expect(await store.photos.get(photo)).toBeDefined();
    expect(await store.outbox.count()).toBe(1);

    attach = "ok";
    expect(await outbox.flush(OWNER, hooks)).toBe("idle");
    expect(await store.photos.get(photo)).toBeUndefined();
    expect(await store.outbox.count()).toBe(0);
  });
});

describe("app.offline.40: a refused attach keeps the files of the photo with the refused record", () => {
  test("app.offline.40: the refused record has its files; sending it again attaches them, and clearing it lets them go", async () => {
    const photo = newId("pho");
    let attach: "refuse" | "ok" = "refuse";
    serverUses(
      http.post("*/v1/photos", () => ok({ id: photo })),
      http.post(`*/v1/photos/${photo}/attach`, () =>
        attach === "ok" ? ok(null) : failure({ code: "INPUT_INVALID", message: "today" }),
      ),
    );
    const { store, outbox, rejected } = await launch();
    await pickPhoto(store, photo);
    await store.outbox.add(attachRow(photo));
    await outbox.flush(OWNER, hooks);
    const [row] = await store.rejected.toArray();
    expect(row?.operation).toBe("photos.attach");
    expect(await store.photos.get(photo)).toBeDefined();

    // sent again: a new write with the files still there
    attach = "ok";
    expect(await rejected.resendRejected(OWNER, row?.id ?? 0)).toBe(true);
    expect(await outbox.flush(OWNER, hooks)).toBe("idle");
    expect(await store.photos.get(photo)).toBeUndefined();

    // refused again and cleared: the files go with the record
    const again = newId("pho");
    serverUses(
      http.post("*/v1/photos", () => ok({ id: again })),
      http.post(`*/v1/photos/${again}/attach`, () =>
        failure({ code: "INPUT_INVALID", message: "today" }),
      ),
    );
    await pickPhoto(store, again);
    await store.outbox.add(attachRow(again));
    await outbox.flush(OWNER, hooks);
    const [second] = await store.rejected.toArray();
    expect(await store.photos.get(again)).toBeDefined();
    expect(await rejected.deleteRejected(OWNER, second?.id ?? 0)).toBe(true);
    expect(await store.photos.get(again)).toBeUndefined();
  });
});

describe("app.offline.41: a row the device cannot read does not stop the rows behind it", () => {
  test("app.offline.41: it is set apart as a refused record the person can clear, and the next write goes", async () => {
    const sent: Array<string> = [];
    serverUses(
      http.post("*/v1/days/*/line", async ({ request }) => {
        sent.push(JSON.stringify(await request.json()));
        return ok(null);
      }),
    );
    const { store, outbox } = await launch();
    // a text that cannot be written as JSON stands for what a corrupt file or a broken value is: the send throws on the device
    await store.outbox.add({ ...lineRow("x"), input: { id: today, text: 1n, today } });
    await store.outbox.add(lineRow("뒤의 한 줄", "2026-01-02"));

    expect(await outbox.flush(OWNER, hooks)).toBe("idle");
    expect(sent).toHaveLength(1);
    const refused = await store.rejected.toArray();
    expect(refused.map((row) => row.code)).toEqual(["DEVICE_UNREADABLE"]);
    expect(await store.outbox.count()).toBe(0);
  });

  test("app.offline.41: a device that fails as a whole ends the flush as a stop to try again, is told to PostHog, and does not reject", async () => {
    const { store, outbox, telemetry } = await launch();
    const heard = vi.spyOn(telemetry, "exception").mockImplementation(() => undefined);
    await store.outbox.add(lineRow("남은 줄"));
    const broken = new Error("QuotaExceededError");
    store.outbox.where = (() => {
      throw broken;
    }) as never;

    await expect(outbox.flush(OWNER, hooks)).resolves.toBe("unreadable");
    expect(heard).toHaveBeenCalledWith(broken, expect.objectContaining({ failure: "outbox" }));
  });
});
