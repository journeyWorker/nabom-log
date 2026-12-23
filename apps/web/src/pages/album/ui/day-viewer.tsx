import type { MomentCard } from "@nabom/domain";
import { useLayoutEffect, useState } from "react";
import { PhotoViewer, useDayPhotos, type DayPhoto } from "~/entities/day-record/index.ts";

/**
 * The photos of a day of the album large, from its pile. More can be added without leaving the viewer. The
 * card already knows how many photos the day has (its three and `+2장`), so the viewer counts all of them from the first
 * frame; the day's photos are read when it opens, and until they are, the card's are there and the rest are places that
 * wait, of the same size. The read fills the places and changes no number (D40).
 */
export function DayViewer({
  card,
  ofDevice,
  openId,
  onOpenId,
}: {
  readonly card: MomentCard;
  /** The card's photos that are drawn from the device's files until the day is read. */
  readonly ofDevice: ReadonlySet<string>;
  readonly openId: string | undefined;
  readonly onOpenId: (id: string | undefined) => void;
}) {
  const read = useDayPhotos(card.day);
  /* the pile's press mounts this: the layer is drawn closed first, so it comes in (one drawn already open is just there) */
  const [drawn, setDrawn] = useState(false);
  useLayoutEffect(() => setDrawn(true), []);
  /* once the day is read its photos are what it has (one taken off elsewhere since the card was read is not there) */
  const answered = read.status === "success";
  const photos: ReadonlyArray<DayPhoto> = answered
    ? read.photos
    : card.photos.map((id, order) => ({
        id,
        day: card.day,
        order,
        ...(ofDevice.has(id) ? { waiting: true } : {}),
      }));
  return (
    <PhotoViewer
      date={card.day}
      photos={photos}
      total={answered ? read.photos.length : card.photos.length + card.morePhotos}
      openId={drawn ? openId : undefined}
      onOpenId={onOpenId}
      above={false}
    />
  );
}
