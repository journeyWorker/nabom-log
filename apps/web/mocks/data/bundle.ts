/**
 * The files of an export as the server writes them, from the mock's rows: the bundle is the domain's own head, the
 * CloudEvents of the journal and the domain's own tail (`bundleHead`, `toCloudEvent`, `bundleTail`). Nothing of the
 * format is written twice.
 */
import {
  type BundlePhoto,
  bundleHead,
  bundleTail,
  DEFAULT_ZONE,
  type ExportSnapshot,
  jsonText,
  toCloudEvent,
} from "@nabom/domain";
import { Result } from "effect";
import { todayOf } from "../../src/shared/lib/dates.ts";
import { findPhotoFile } from "../record/photos.ts";
import type { MockState } from "../types.ts";
import { journalOf, OWNER } from "./journal.ts";

export const snapshotOf = (state: MockState): ExportSnapshot => ({
  schedule: {
    items: state.items,
    series: state.series,
    overrides: state.overrides,
    orders: state.orders,
  },
  routine: {
    routines: state.routine.routines,
    rests: state.routine.rests,
    stickers: state.routine.stickers,
  },
  record: {
    emotions: state.record.emotions,
    days: state.record.days,
    photos: state.record.photos,
  },
});

const sha256Of = async (bytes: Uint8Array<ArrayBuffer>): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/** The photos of the list in a bundle: the ones uploaded, with the hash of the file the mock holds (a seeded photo has none: its id's). */
const photosOf = async (state: MockState): Promise<ReadonlyArray<BundlePhoto>> => {
  const out: Array<BundlePhoto> = [];
  for (const photo of state.record.photos) {
    if (!state.record.uploads.includes(photo.id)) continue;
    const file = await findPhotoFile(photo.id);
    out.push({
      id: photo.id,
      date: photo.day,
      sha256: file?.imageSha256 ?? (await sha256Of(new TextEncoder().encode(photo.id))),
      file: `photos/${photo.id}.jpg`,
    });
  }
  return out;
};

/** The bundle of the account as it is at `createdAt`. */
export const bundleOf = async (state: MockState, createdAt: number): Promise<string> => {
  const events = journalOf(state, createdAt, todayOf(new Date(createdAt))).map((entry) => {
    const event = toCloudEvent(entry);
    if (Result.isFailure(event)) throw new Error(event.failure);
    return Result.getOrThrow(jsonText(event.success));
  });
  return (
    Result.getOrThrow(bundleHead({ exportedAt: createdAt, zone: DEFAULT_ZONE, owner: OWNER })) +
    events.join(",") +
    Result.getOrThrow(bundleTail(snapshotOf(state), await photosOf(state)))
  );
};
