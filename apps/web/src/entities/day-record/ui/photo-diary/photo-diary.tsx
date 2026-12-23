import { useEffect, useId, useRef, useState } from "react";
import { useDayPhotos, useDayRecord, type DayPhoto } from "../../model/use-reads.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import {
  dropPhotoSlots,
  useDayPhotoStatus,
  usePhotoActions,
  usePhotoSlots,
} from "~/shared/outbox/index.ts";
import { SectionTitle, Skeleton, showToast } from "~/shared/ui/index.ts";
import { DURATIONS, EASES, Fade, Follow } from "~/shared/ui/motion/index.ts";
import { useAddPhotos } from "../../model/use-add-photos.ts";
import { dayTiles } from "../photo-status/day-tiles.ts";
import { PhotoSheet } from "../photo-status/photo-sheet.tsx";
import { PhotoStatusCell } from "../photo-status/photo-status-cell.tsx";
import { useLargeText } from "../photo-status/use-large-text.ts";
import { DiaryField } from "./diary-field.tsx";
import { PhotoGrid } from "./photo-grid.tsx";
import { PhotoViewer } from "./photo-viewer.tsx";
import { useTileFocus } from "./tile-focus.ts";
import { useTileTurn } from "./tile-turn.ts";

/** The places of the photos and of the diary while they are read, the height they will have. */
function Skeletons() {
  return (
    <div aria-label={m.common_loading()} className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((tile) => (
          <Skeleton key={tile} className="aspect-square w-full rounded-chip" />
        ))}
      </div>
      <Skeleton className="h-45.5 w-full rounded-chip" />
    </div>
  );
}

/**
 * The 사진 & 일기 section of a day: beside its title the one thing the photos say, the photos with `사진 추가`, and under
 * them the diary. A photo is picked, made smaller on the device and put on the day; pressing one shows it large with
 * `떼기`, or, when it did not get on, the sheet that says why. A day that has not come has neither the photos nor the
 * diary, and says nothing in their place: the date above says why.
 */
export function PhotoDiary({
  date,
  online,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
}) {
  const headingId = useId();
  const photos = useDayPhotos(date);
  const day = useDayRecord(date);
  const saying = useDayPhotoStatus(date);
  const actions = usePhotoActions();
  const owner = useViewer().data?.id;
  const large = useLargeText();
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  const [sheetId, setSheetId] = useState<string | undefined>(undefined);
  const ahead = date > todayOf();
  const slots = usePhotoSlots(owner);
  const onDay = slots.rows.filter((slot) => slot.day === date);
  const attached = new Set(photos.photos.map((photo) => photo.id));
  const add = useAddPhotos(
    date,
    onDay.filter((slot) => !attached.has(slot.id)),
  );
  const tiles = saying.ready ? dayTiles(photos.photos, saying.places) : [];
  const grid = useRef<HTMLUListElement>(null);
  const focus = useTileFocus(grid);
  const turn = useTileTurn(tiles.map((tile) => tile.id));
  // a place beside its own photo is left over (another version of the app put the photo on the day)
  const leftOver = onDay
    .filter((slot) => attached.has(slot.id))
    .map((slot) => slot.id)
    .join(" ");
  useEffect(() => {
    if (owner !== undefined && leftOver !== "") dropPhotoSlots(owner, leftOver.split(" "));
  }, [owner, leftOver]);
  const reads = [photos.status, day.status];
  const status = reads.every((each) => each === "success")
    ? "success"
    : reads.includes("error")
      ? "error"
      : "pending";
  /* a read that cannot be answered is said once, at the foot of the page: here the place is left empty */
  const unread = status === "error" || (status === "pending" && !online);
  // the places are drawn with the photos, so nothing moves when they are read
  const ready = status === "success" && saying.ready;

  const detach = ({ id, order }: DayPhoto): void => {
    setOpenId(undefined);
    focus.leave(id);
    void actions.detach({ id, day: date, order }).then((undo) => {
      if (undo === undefined) return;
      showToast({
        message: m.record_photo_detached(),
        action: {
          label: m.common_undo(),
          onClick: () => {
            undo();
            focus.comeBack({ id, order });
          },
        },
      });
    });
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 pt-8">
      <div className={cx("flex items-center gap-3", large && "flex-wrap gap-y-0")}>
        <SectionTitle id={headingId}>{m.record_section_diary()}</SectionTitle>
        {/* 44px on a line of 24: it stands 10px over and under it, and the line is as tall as it was. With large letters
            it has the rest of the title's line, or a line of its own where that rest is under 9rem: the width and the
            text decide it, never what the cell says */}
        <div className={large ? "min-w-[9rem] flex-1" : "-my-[10px] ml-auto w-30 shrink-0"}>
          <PhotoStatusCell
            date={date}
            place="title"
            onOpenSheet={setSheetId}
            onRetry={(id) => {
              const tile = tiles.find((each) => each.id === id);
              if (tile !== undefined) focus.stay(tile);
            }}
          />
        </div>
      </div>
      <Fade
        face={!ahead && !unread && (ready || status !== "success" ? status : "pending")}
        className="[&>div]:flex [&>div]:flex-col [&>div]:gap-3"
      >
        {!ahead && !ready && !unread && <Skeletons />}
        {!ahead && ready && (
          <>
            <PhotoGrid
              listRef={grid}
              tiles={tiles}
              pending={add.reducing > 0}
              done={add.done}
              total={add.total}
              earlier={add.earlier}
              turn={turn}
              onOpen={(photo) => setOpenId(photo.id)}
              onOpenSheet={setSheetId}
              onPick={add.pick}
              pickerRef={add.pickerRef}
            />
            {/* what stands under the photos is carried to its new place when a row of them comes or goes by the person */}
            <Follow slides={DURATIONS.base} ease={EASES.enter} turn={turn}>
              <div>
                <DiaryField key={date} date={date} held={day.record.diary} online={online} />
              </div>
            </Follow>
          </>
        )}
      </Fade>
      <PhotoSheet
        date={date}
        openId={sheetId}
        onOpenId={setSheetId}
        /* the new photo is drawn in the old one's place */
        onReplaced={() => undefined}
        onErase={focus.leave}
        onActed={focus.stay}
      />
      <PhotoViewer
        date={date}
        photos={photos.photos}
        openId={openId}
        onOpenId={setOpenId}
        onDetach={detach}
      />
    </section>
  );
}
