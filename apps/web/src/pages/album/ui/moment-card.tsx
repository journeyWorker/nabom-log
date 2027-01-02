import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { MomentCard as Moment } from "@nabom/domain";
import {
  DayPhotoAdd,
  EmotionFaceById,
  PhotoStatusCell,
  PhotoThumb,
  useLargeText,
} from "~/entities/day-record/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { useDayPhotoStatus, usePendingPhotos } from "~/shared/outbox/index.ts";
import { Card, MemoriesStack, Pressable } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { useCardRoom } from "./card-room.ts";

/**
 * A photo the visit found on the device, or one chosen in its place: drawn from the device's file, which stays drawn
 * after the photo has gone up, so it is not read again from the server during the visit. One being made small has no file
 * yet, and is read when it has. The list of the device's files is told a moment after a photo has gone, so a picture that
 * comes onto the card then finds no file and is the server's (`sent`).
 */
function DevicePicture({ id, onDevice }: { readonly id: string; readonly onDevice: boolean }) {
  const filed = usePendingPhotos(useViewer().data?.id).some((photo) => photo.id === id);
  const [had, setHad] = useState(filed);
  if (filed && !had) setHad(true);
  return (
    <PhotoThumb
      key={had ? "file" : "none"}
      photoId={id}
      size="fill"
      /* one that went up before its file was ever seen here is the server's */
      waiting={had || onDevice}
      sent={!onDevice}
      className="h-full"
    />
  );
}

/**
 * A day with a photo or a diary, one brick of the album's wall (a `Card` on the tile face): the day's photos as a pile
 * (Avara's `memories-card`, the first in front and the next two tilted behind it, `+2장` for the rest), and under it the
 * date, its top mood and the first two lines of the diary (or the day's line when it has no diary). The pile opens the
 * photos large (`onView`, the first one shown); the words open the day's page. Even a day with just words can add photos.
 *
 * A card of words that photos are picked on makes room for the pile then, and keeps it (D150): its neighbours under it
 * give way in 200ms, and neither the files nor the sending move anything after.
 *
 * What becomes of the day's photos is said by a status cell laid over the card, so the card is as tall with it as
 * without: over the foot of the pile, where `+2장` gives way to it, or over the last line of a card of words. It is one
 * cell that changes its place, so a reader hears the first thing it says as the pile comes. In the page it stands as it
 * is seen, before the words or after them, so Tab and a reader meet the three in that order.
 */
export function MomentCard({
  card,
  ofDevice,
  emptied,
  quiet,
  onView,
  onOpenSheet,
  onPick,
}: {
  readonly card: Moment;
  /** The photos drawn from the device's files. */
  readonly ofDevice: ReadonlySet<string>;
  /** Its pile has no photo left: the room stays for the visit. */
  readonly emptied: boolean;
  /** The head line speaks of this day: the card says nothing. */
  readonly quiet: boolean;
  /** The pile was pressed: the day's photos open large, `photos` the ones of the card that can. */
  readonly onView: (photos: Moment["photos"]) => void;
  /** The cell was pressed: the sheet of `id`, which gives the focus back to what `add` finds. */
  readonly onOpenSheet: (
    day: LocalDate,
    id: string,
    add: () => HTMLElement | null | undefined,
  ) => void;
  /** Photos were picked on this card: `bare`, their ids when it had no picture, which stand on it at once. */
  readonly onPick: (day: LocalDate, bare: ReadonlyArray<string>) => void;
}) {
  const navigate = useNavigate();
  const large = useLargeText();
  const lines = card.diaryLines ?? (card.line === undefined ? [] : [card.line]);
  const date = formatShortWeekday(card.day);
  const { summary, places } = useDayPhotoStatus(card.day);
  const statusOf = (id: string) => places.find((place) => place.id === id)?.status.kind;
  const said = quiet ? undefined : summary;
  /* words with no button stand in from the card's edge */
  const plain = said !== undefined && said.kind !== "retry" && said.kind !== "failed";
  const add = useRef<HTMLDivElement>(null);
  const addButton = () => add.current?.querySelector("button");
  /* one that is being made or did not get on has no large view: the pile opens what can, else the failure, else
     nothing, and then it is a picture that takes no press */
  const openable = card.photos.filter((id) => {
    const status = statusOf(id);
    return status !== "failed" && status !== "reducing";
  });
  const failed = card.photos.find((id) => statusOf(id) === "failed");
  const view =
    openable.length > 0
      ? () => onView(openable)
      : failed === undefined
        ? undefined
        : () => onOpenSheet(card.day, failed, addButton);
  const pile = card.photos.length > 0 || emptied;
  const whole = useRef<HTMLDivElement>(null);
  useCardRoom(whole, pile);
  const words = (
    <Pressable
      key="words"
      aria-label={m.growth_moments_open({ date })}
      onClick={() => {
        openDayAnew(card.day);
        void navigate({ to: "/day/$date", params: { date: card.day } });
      }}
      className="flex flex-col gap-1 rounded-control p-2 text-left transition-colors duration-instant ease-out hover:bg-accent active:bg-accent motion-reduce:transition-none"
    >
      <span className="flex min-h-7 items-center justify-between gap-2">
        <span className="tabular text-label font-bold text-muted-foreground">{date}</span>
        {card.mood !== undefined && <EmotionFaceById emotionId={card.mood} size={28} />}
      </span>
      {lines.map((line, index) => (
        <span key={index} title={line} className="line-clamp-2 break-words text-body">
          {line}
        </span>
      ))}
    </Pressable>
  );
  const told = (
    <div
      key="told"
      data-slot="card-photo-status"
      className={cx(
        "pointer-events-none absolute inset-x-0 h-target",
        pile ? "bottom-full mb-[9px]" : "-bottom-1",
        plain && (pile ? !large && "pr-4" : "pr-2"),
      )}
    >
      {/* the card's own face under what is said, so it does not read as one with the words below it */}
      {!pile && (
        <span
          aria-hidden
          className={cx(
            "absolute inset-x-0 bg-tile transition-opacity duration-fast motion-reduce:transition-none",
            large ? "bottom-0 h-9" : "inset-y-1",
            said === undefined && "opacity-0",
          )}
        />
      )}
      <div className="relative">
        <PhotoStatusCell
          date={card.day}
          place="card"
          quiet={quiet}
          onOpenSheet={(id) => onOpenSheet(card.day, id, addButton)}
          onRetry={() => addButton()?.focus({ preventScroll: true })}
        />
      </div>
    </div>
  );
  return (
    /* the cell comes down with the pile's foot as the room opens: what of it is over the card's top is not drawn */
    <Card
      ref={whole}
      variant="flat"
      data-slot="moment-card"
      data-day={card.day}
      className="p-2 has-data-opens:[clip-path:inset(0_-24px_-24px)]"
    >
      {/* the cards behind lean out at the sides, and the front one's shadow falls on what is under it: the room cuts the
          foot of the pile while it opens, and nothing of it after */}
      <div
        data-slot="card-room"
        className="[&>div]:overflow-visible data-opens:[&>div]:overflow-x-visible data-opens:[&>div]:overflow-y-clip"
      >
        <Collapse show={pile} duration="base">
          {/* the space under the pile is in its room: outside it would be there at once */}
          <div className="pb-1">
            <MemoriesStack
              label={emptied ? undefined : m.growth_moments_photos({ date })}
              onOpen={view}
              more={card.morePhotos}
              moreHidden={said !== undefined}
              className="w-full px-3 pt-3"
              pictures={
                emptied
                  ? [<span key="none" className="block size-full bg-muted" />]
                  : card.photos.map((photo) =>
                      ofDevice.has(photo) ? (
                        <DevicePicture
                          key={photo}
                          id={photo}
                          onDevice={statusOf(photo) !== undefined && statusOf(photo) !== "sent"}
                        />
                      ) : (
                        <PhotoThumb key={photo} photoId={photo} size="fill" className="h-full" />
                      ),
                    )
              }
            />
          </div>
        </Collapse>
      </div>
      <div className="relative flex flex-col">{pile ? [told, words] : [words, told]}</div>
      <div ref={add} className="mt-1">
        <DayPhotoAdd
          date={card.day}
          onPicked={(ids) => onPick(card.day, card.photos.length === 0 ? ids : [])}
        />
      </div>
    </Card>
  );
}
