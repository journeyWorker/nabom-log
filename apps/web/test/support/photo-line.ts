/** One launch's modules over the person's store, and photos put in it where a test needs them: for the rules of the line. */
import { http } from "msw";
import { vi } from "vite-plus/test";
import { ok } from "../../mocks/envelope.ts";
import type { NabomDb, OutboxRow } from "~/shared/outbox/db.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { SEED_OWNER } from "./device-store.ts";
import { mockState, serverUses } from "./dom.tsx";
import { photoIdIn } from "./photo-pick.ts";

export const OWNER = SEED_OWNER;
export const WITHIN = 5000;
export const today = todayOf();

const bytes = (text: string) => ({
  data: new TextEncoder().encode(text).buffer as ArrayBuffer,
  type: "image/jpeg",
});

export const launch = async () => {
  vi.resetModules();
  // dynamic on purpose: a window reads these modules anew (`vi.resetModules`), which a static import cannot do
  const db = await import("~/shared/outbox/db.ts");
  const outbox = await import("~/shared/outbox/index.ts");
  const line = await import("~/shared/outbox/photo-erase.ts");
  const progress = await import("~/shared/outbox/photo-progress.ts");
  db.openDeviceStore(OWNER);
  const refused: string[] = [];
  const flush = () =>
    outbox.flush(OWNER, {
      applied: () => undefined,
      rejected: (row) => void refused.push(row.operation),
      stopped: () => undefined,
    });
  return { store: db.deviceStore(OWNER), outbox, line, progress, flush, refused };
};

export const attachRow = (
  id: string,
  order: number,
  more: Partial<OutboxRow> = {},
): Omit<OutboxRow, "seq"> => ({
  key: uuidv7(),
  owner: OWNER,
  operation: "photos.attach",
  input: { id, day: today, today, order },
  createdAt: Date.now(),
  ...more,
});

export const putFiles = (store: NabomDb, id: string) =>
  store.photos.add({
    id,
    owner: OWNER,
    image: bytes(`image ${id}`),
    thumbnail: bytes(`thumb ${id}`),
    createdAt: Date.now(),
  });

/** A photo with its files on the line. `more`: `unsent` for one whose attach was never sent. */
export const onLine = async (
  store: NabomDb,
  order: number,
  more: Partial<OutboxRow> = { unsent: true },
): Promise<string> => {
  const id = newId("pho");
  await putFiles(store, id);
  await store.outbox.add(attachRow(id, order, more));
  return id;
};

/** The server takes files, but those of the photos in `down`. */
export const takeFiles = (down: ReadonlySet<string> = new Set()) =>
  serverUses(
    http.post("*/v1/photos", async ({ request }) => {
      const id = photoIdIn(await request.text()) ?? "";
      if (down.has(id)) return new Response("bad gateway", { status: 500 });
      mockState().record.uploads.push(id);
      return ok({ id });
    }),
  );

/** The ids of the day's photos on the server, in their order. */
export const onServer = (): ReadonlyArray<string> =>
  mockState()
    .record.photos.filter((photo) => photo.day === today)
    .toSorted((a, b) => a.order - b.order)
    .map((photo) => photo.id);

/** Every row of the photo tables that names a photo, for "nothing changed". */
export const photoRows = async (store: NabomDb) => ({
  slots: await store.photoSlots.toArray(),
  originals: (await store.photoIntake.toArray()).map((row) => row.id),
  outbox: await store.outbox.toArray(),
  rejected: await store.rejected.toArray(),
  files: await store.photos.toCollection().primaryKeys(),
});
