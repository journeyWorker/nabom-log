import type { Ref } from "react";
import { byPlace } from "@nabom/domain";
import type { DayPhoto } from "../../model/use-reads.ts";
import type { AddPhotos } from "../../model/use-add-photos.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { m } from "~/shared/i18n/index.ts";
import { usePhotoProgress, useUploadsFailing, type PhotoSlotRow } from "~/shared/outbox/index.ts";
import { useOnline } from "~/shared/lib/window/index.ts";
import { IconAlert, IconWifiOff } from "~/shared/ui/art/index.ts";
import { Pressable, ProgressRing, Spinner } from "~/shared/ui/index.ts";
import { DURATIONS, Fade, MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";
import { PhotoAddTile } from "./photo-add-tile.tsx";

const TILE = "relative aspect-square w-full overflow-hidden rounded-chip";
/* a tile's list item takes the focus only when its button cannot: it shows the one focus ring then */
const ITEM = "rounded-chip outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The mark over a photo that has not gone up, Avara's `upload` item on the photo's own tile: it waits its turn (a turning
 * mark), then a ring of Avara's `progress` (circular) fills as its files go, with the percent under it; the value is the
 * one the sending has (D83), not one made up to look busy. The bytes take it to 95% and the ring stands there while the
 * server keeps the photo; the mark is gone at once when it has. Nothing turns while nothing is on its way: with no
 * connection the mark stands still and says the photo goes up when there is one, and a photo whose upload failed says
 * that it did not go up until it is sent again.
 */
function Sending({ id }: { readonly id: string }) {
  const progress = usePhotoProgress(id);
  const failing = useUploadsFailing([id]).length > 0;
  const online = useOnline();
  const percent = progress === undefined ? undefined : Math.round(progress * 100);
  const still =
    percent !== undefined ? undefined : !online ? "offline" : failing ? "failed" : undefined;
  return (
    <span data-slot="photo-sending" className="absolute inset-0 bg-background/40">
      <Fade inline face={still ?? "sending"} className="size-full [&>span]:size-full">
        <span className="flex size-full flex-col items-center justify-center gap-1">
          {still !== undefined ? (
            <span className="rounded-full bg-background/85 p-0.5 text-foreground">
              {still === "offline" ? <IconWifiOff size={20} /> : <IconAlert size={20} />}
            </span>
          ) : percent === undefined ? (
            <Spinner aria-label={m.record_photo_uploading()} className="size-6 text-foreground" />
          ) : (
            <ProgressRing
              value={percent}
              aria-label={m.record_photo_percent({ percent })}
              className="rounded-full bg-background/85 p-0.5"
            />
          )}
          {/* the words of the mark, on a plate of their own so any photo under them can be read past; the ring tells a reader the same, and the strip under the photos tells a reader what did not go up */}
          <span
            aria-hidden
            className="tabular rounded-full bg-background/85 px-2 py-0.5 text-caption text-foreground"
          >
            {still === "offline"
              ? m.record_photo_goes_later()
              : still === "failed"
                ? m.record_photo_not_up()
                : percent === undefined
                  ? m.record_photo_uploading()
                  : m.record_photo_percent({ percent })}
          </span>
        </span>
      </Fade>
    </span>
  );
}

/** A picked photo's place: turning while its photo is read and made small, marked when that did not work. */
function Place({
  place,
  at,
  total,
  progress,
  onOpen,
}: {
  readonly place: PhotoSlotRow;
  /** Where the tile stands among the `total` of the grid, `사진 추가` left out. */
  readonly at: number;
  readonly total: number;
  readonly progress: string | undefined;
  readonly onOpen: () => void;
}) {
  if (place.failed !== undefined)
    return (
      <Pressable
        data-slot="photo-place"
        aria-label={m.record_photo_not_up_at({ n: at, total })}
        onClick={onOpen}
        className={`${TILE} flex flex-col items-center justify-center gap-1 bg-muted`}
      >
        <span aria-hidden className="rounded-full bg-background/85 p-0.5 text-foreground">
          <IconAlert size={20} />
        </span>
        <span className="rounded-full bg-background/85 px-2 py-0.5 text-caption text-foreground">
          {m.record_photo_not_up()}
        </span>
      </Pressable>
    );
  return (
    <span
      data-slot="photo-place"
      className={`${TILE} flex flex-col items-center justify-center gap-1 bg-muted`}
    >
      <Spinner aria-label={m.record_photo_reducing()} className="size-6" />
      <span aria-hidden className="text-caption text-muted-foreground">
        {m.record_photo_reducing()}
      </span>
      {progress !== undefined && (
        <span aria-hidden className="tabular-nums text-caption text-muted-foreground">
          {progress}
        </span>
      )}
    </span>
  );
}

/**
 * The photos of the day and the places of the picked photos that are not on it yet, three to a row, in the order they
 * were picked, then `사진 추가`. A photo that has not gone up yet shows a small ring on it. When the person adds or takes
 * away a tile (`turn` goes up), the others slide to their new places (D40).
 */
export function PhotoGrid({
  listRef,
  photos,
  places,
  pending,
  done,
  total,
  earlier,
  turn,
  onOpen,
  onOpenPlace,
  onPick,
  onPress,
  pickerRef,
}: {
  /** The grid's list, for the focus of its tiles (`useTileFocus`). */
  readonly listRef: Ref<HTMLUListElement>;
  readonly photos: ReadonlyArray<DayPhoto>;
  readonly places: ReadonlyArray<PhotoSlotRow>;
  readonly pending: boolean;
  /** Of the photos of the last pick: how many are done, and how many were picked. */
  readonly done: number;
  readonly total: number;
  /** Places that are not of the last pick: its `n/m` is not put on them. */
  readonly earlier: ReadonlySet<string>;
  /** Goes up when the person changed which tiles there are (`useTileTurn`). */
  readonly turn: number;
  readonly onOpen: (photo: DayPhoto) => void;
  readonly onOpenPlace: (place: PhotoSlotRow) => void;
  readonly onPick: AddPhotos["pick"];
  readonly onPress: AddPhotos["choose"];
  readonly pickerRef: AddPhotos["pickerRef"];
}) {
  const tiles = [
    // a photo's number counts photos alone: a place is not one yet
    ...photos.map((photo, index) => ({
      id: photo.id,
      order: photo.order,
      photo,
      n: index + 1,
      place: undefined,
    })),
    ...places.map((place) => ({
      id: place.id,
      order: place.order,
      photo: undefined,
      n: 0,
      place,
    })),
  ].toSorted(byPlace);
  const first = tiles.find(
    (tile) => tile.place !== undefined && tile.place.failed === undefined && !earlier.has(tile.id),
  );
  return (
    <ul ref={listRef} className="grid grid-cols-3 gap-2">
      <MotionRows>
        {tiles.map(({ id, order, n, photo, place }, index) => (
          // the item stays while its place turns and becomes the photo, so it can hold the focus its button had
          <MotionRow
            key={id}
            moves={turn}
            slides={DURATIONS.base}
            tabIndex={-1}
            className={ITEM}
            data={{ "data-tile": id, "data-order": order }}
          >
            {photo === undefined ? (
              <Place
                place={place}
                at={index + 1}
                total={tiles.length}
                progress={
                  id === first?.id && total > 1 && done < total
                    ? m.record_photo_progress({ done: Math.min(done + 1, total), total })
                    : undefined
                }
                onOpen={() => onOpenPlace(place)}
              />
            ) : (
              <Pressable
                aria-label={m.record_photo_open({ n })}
                onClick={() => onOpen(photo)}
                className={`${TILE} block`}
              >
                <PhotoThumb photoId={photo.id} size="fill" waiting={photo.waiting === true} />
                {photo.waiting === true && <Sending id={photo.id} />}
              </Pressable>
            )}
          </MotionRow>
        ))}
        <MotionRow key="add" moves={turn} slides={DURATIONS.base} tabIndex={-1} className={ITEM}>
          <PhotoAddTile onPick={onPick} onPress={onPress} pickerRef={pickerRef} pending={pending} />
        </MotionRow>
      </MotionRows>
    </ul>
  );
}
