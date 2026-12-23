/** The photos of a day as they stand, the ones on it and the ones that have something to say, and what each is called. */
import { byPlace } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import type { PhotoPlace, PhotoStatus } from "~/shared/outbox/index.ts";
import type { DayPhoto } from "../../model/use-reads.ts";

export interface DayTile {
  readonly id: string;
  readonly order: number;
  /** The photo on the day; none for a place still being made, one that did not get on, or a refused one. */
  readonly photo: DayPhoto | undefined;
  /** What it has to say; none for a photo that is simply there. */
  readonly status: PhotoStatus | undefined;
}

export const dayTiles = (
  photos: ReadonlyArray<DayPhoto>,
  places: ReadonlyArray<PhotoPlace>,
): ReadonlyArray<DayTile> => {
  const saying = new Map(places.map((place) => [place.id, place]));
  const tiles: Array<DayTile> = photos.map((photo) => {
    const status = saying.get(photo.id)?.status;
    saying.delete(photo.id);
    return { id: photo.id, order: photo.order, photo, status };
  });
  for (const { id, order, status } of saying.values())
    tiles.push({ id, order, photo: undefined, status });
  return tiles.toSorted(byPlace);
};

/** What the picture at place `n` of the day (from 1) is called: a press opens it large, or its failure. */
export const photoName = ({ status }: DayTile, n: number): string =>
  status?.kind === "failed"
    ? m.record_photo_name_failed({ n })
    : status?.kind === "sending"
      ? m.record_photo_name_sending({ n })
      : m.record_photo_open({ n });
