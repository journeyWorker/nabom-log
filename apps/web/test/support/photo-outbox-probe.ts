import { newId } from "~/shared/lib/ids.ts";
import { openDeviceStore } from "~/shared/outbox/db.ts";
import { enqueue, flush } from "~/shared/outbox/outbox.ts";
import { keepPhoto } from "~/shared/outbox/photos.ts";

const owner = "person";
const day = "2026-12-08";

const jpeg = async (side: number): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const { promise, resolve, reject } = Promise.withResolvers<Blob>();
  canvas.toBlob(
    (blob) => (blob === null ? reject(new Error("No JPEG")) : resolve(blob)),
    "image/jpeg",
  );
  return promise;
};

export const pick = async (legacy: boolean) => {
  const store = openDeviceStore(owner);
  const id = newId("pho");
  const image = await jpeg(96);
  const thumbnail = await jpeg(32);
  if (legacy) {
    await store.photos.add({ owner, id, image, thumbnail, createdAt: Date.now() });
  } else {
    await keepPhoto(owner, id, { image, thumbnail });
  }
  await enqueue(owner, "photos.attach", { id, day, today: day });
  return { id, image: image.size, thumbnail: thumbnail.size };
};

export const sendWaiting = async () => {
  openDeviceStore(owner);
  return flush(owner, {
    applied: () => undefined,
    rejected: () => undefined,
    stopped: () => undefined,
  });
};

Object.assign(globalThis, { photoOutboxProbe: { pick, sendWaiting } });
