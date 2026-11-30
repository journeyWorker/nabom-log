import type { MomentCard } from "@nabom/domain";
import { PhotoViewer, useDayPhotos, type DayPhoto } from "~/entities/day-record/index.ts";

/**
 * The photos of a day of the album large, from its pile (the shared viewer, without `떼기`: the album only looks). The
 * day's photos are read when it opens; until they are, the ones its card holds are there, so the first one is shown at
 * once and the others join when the read answers.
 */
export function DayViewer({
  card,
  openId,
  onOpenId,
}: {
  readonly card: MomentCard;
  readonly openId: string | undefined;
  readonly onOpenId: (id: string | undefined) => void;
}) {
  const read = useDayPhotos(card.day);
  const photos: ReadonlyArray<DayPhoto> =
    read.status === "success" && read.photos.length > 0
      ? read.photos
      : card.photos.map((id, order) => ({ id, day: card.day, order }));
  return <PhotoViewer photos={photos} openId={openId} onOpenId={onOpenId} above={false} />;
}
