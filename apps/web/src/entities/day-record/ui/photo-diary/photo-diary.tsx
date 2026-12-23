import { useEffect, useId, useRef, useState } from "react";
import { useDayPhotos, useDayRecord, type DayPhoto } from "../../model/use-reads.ts";
import { useRecordActions } from "../../model/use-record-actions.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import {
  dropPhotoSlots,
  RefusalLines,
  UnsentMark,
  usePhotoSlots,
  useRefusalsAt,
  useUnsentAt,
  type PhotoSlotRow,
} from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { ConfirmDialog, SectionTitle, Skeleton, showToast } from "~/shared/ui/index.ts";
import {
  Collapse,
  DURATIONS,
  EASES,
  Fade,
  Follow,
  useReducedMotion,
} from "~/shared/ui/motion/index.ts";
import { useAddPhotos, type AddPhotos } from "../../model/use-add-photos.ts";
import { DiaryField } from "./diary-field.tsx";
import {
  PhotoFailure,
  PhotoIntakeFailure,
  usePhotoUploadFailure,
  WHY_NOT_ON,
} from "./photo-failure.tsx";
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

/** The strip of one place, asked for by pressing it: why its photo did not get on, and what can be done. */
function PlaceFailure({
  place,
  add,
  onErase,
  onClose,
}: {
  readonly place: PhotoSlotRow;
  readonly add: AddPhotos;
  readonly onErase: () => void;
  readonly onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const retry = add.retryPlace(place);
  const strip = useRef<HTMLDivElement>(null);
  // the strip stands at the top of the photos, and the place pressed may be rows below it
  useEffect(() => {
    strip.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [reduce]);
  return (
    <div ref={strip}>
      <PhotoFailure
        message={m.record_photo_reduce_failed({ count: 1 })}
        why={WHY_NOT_ON[place.failed ?? "other"]()}
        onRetry={
          retry &&
          (() => {
            onClose();
            retry.run();
          })
        }
        retryWaits={retry?.waits}
        onErase={onErase}
        onClose={onClose}
      />
    </div>
  );
}

/**
 * The 사진 & 일기 section of a day: the photos with `사진 추가`, and under them the diary. A photo is picked, made
 * smaller on the device and put on the day; pressing one shows it large with `떼기`. A day that has not come has
 * neither the photos nor the diary, and says nothing in their place: the date above says why.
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
  const actions = useRecordActions();
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "photos", date);
  const unsent = useUnsentAt(owner, "photos", date, online);
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  const ahead = date > todayOf();
  const sync = useSync();
  const slots = usePhotoSlots(owner);
  const [openPlaceId, setOpenPlaceId] = useState<string | undefined>(undefined);
  const [erasing, setErasing] = useState<{ readonly id: string; readonly open: boolean }>();
  const onDay = slots.rows.filter((slot) => slot.day === date);
  const attached = new Set(photos.photos.map((photo) => photo.id));
  const places = onDay.filter((slot) => !attached.has(slot.id));
  const add = useAddPhotos(date, places);
  const tileFocus = useTileFocus();
  const turn = useTileTurn([...attached, ...places.map((place) => place.id)]);
  const opened = places.find((slot) => slot.id === openPlaceId && slot.failed !== undefined);
  // a place beside its own photo is left over (another version of the app put the photo on the day)
  const leftOver = onDay
    .filter((slot) => attached.has(slot.id))
    .map((slot) => slot.id)
    .join(" ");
  useEffect(() => {
    if (owner !== undefined && leftOver !== "") dropPhotoSlots(owner, leftOver.split(" "));
  }, [owner, leftOver]);
  const upload = usePhotoUploadFailure(
    photos.photos.filter((photo) => photo.waiting === true).map((photo) => photo.id),
  );
  const reads = [photos.status, day.status];
  const status = reads.every((each) => each === "success")
    ? "success"
    : reads.includes("error")
      ? "error"
      : "pending";
  /* a read that cannot be answered is said once, at the foot of the page: here the place is left empty */
  const unread = status === "error" || (status === "pending" && !online);
  // the places are drawn with the photos, so nothing moves when they are read
  const ready = status === "success" && slots.ready;

  const detach = ({ id, order }: DayPhoto): void => {
    setOpenId(undefined);
    void actions.detachPhoto(id).then((kept) => {
      if (kept)
        showToast({
          message: m.record_photo_detached(),
          action: {
            label: m.common_undo(),
            onClick: () => void actions.attachPhoto(id, date, order),
          },
        });
    });
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 pt-8">
      <div className="flex items-center gap-3">
        <SectionTitle id={headingId}>{m.record_section_diary()}</SectionTitle>
        <UnsentMark show={unsent} />
      </div>
      <Fade
        face={!ahead && !unread && (ready || status !== "success" ? status : "pending")}
        className="[&>div]:flex [&>div]:flex-col [&>div]:gap-3"
      >
        {!ahead && !ready && !unread && <Skeletons />}
        {!ahead && ready && (
          <>
            <div className="relative">
              <PhotoGrid
                listRef={tileFocus.list}
                photos={photos.photos}
                places={places}
                pending={add.reducing > 0}
                done={add.done}
                total={add.total}
                earlier={add.earlier}
                turn={turn}
                onOpen={(photo) => setOpenId(photo.id)}
                onOpenPlace={(place) => {
                  // one strip at a time, and this one speaks of this place alone
                  add.dismissFailed();
                  setOpenPlaceId(place.id);
                }}
                onPick={(files) => {
                  setOpenPlaceId(undefined);
                  add.pick(files);
                }}
                onPress={add.choose}
                pickerRef={add.pickerRef}
              />
              {/* Intake can answer late; show it over the photo area without moving the diary. */}
              <div className="absolute inset-x-0 top-0 z-10">
                <Fade
                  face={
                    opened === undefined
                      ? add.reducing === 0 && add.failed > 0 && "intake"
                      : `place:${opened.id}`
                  }
                >
                  {opened === undefined ? (
                    <PhotoIntakeFailure add={add} />
                  ) : (
                    <PlaceFailure
                      place={opened}
                      add={add}
                      onErase={() => setErasing({ id: opened.id, open: true })}
                      onClose={() => {
                        tileFocus.stay(opened);
                        setOpenPlaceId(undefined);
                      }}
                    />
                  )}
                </Fade>
              </div>
              <Follow slides={DURATIONS.base} ease={EASES.enter} turn={turn}>
                <Collapse show={upload.count > 0} duration="base">
                  <div className="pt-3">
                    <PhotoFailure
                      message={m.record_photo_upload_failed({ count: upload.count })}
                      why={m.record_photo_why_upload()}
                      onRetry={upload.retry}
                      onClose={upload.dismiss}
                    />
                  </div>
                </Collapse>
              </Follow>
            </div>
            {/* what stands under the photos is carried to its new place when a row of them comes or goes by the person */}
            <Follow slides={DURATIONS.base} ease={EASES.enter} turn={turn}>
              <div className="flex flex-col gap-3">
                <RefusalLines messages={reasons} />
                <DiaryField key={date} date={date} held={day.record.diary} online={online} />
              </div>
            </Follow>
          </>
        )}
      </Fade>
      <PhotoViewer
        date={date}
        photos={photos.photos}
        openId={openId}
        onOpenId={setOpenId}
        onDetach={detach}
      />
      <ConfirmDialog
        open={erasing?.open === true}
        onOpenChange={(open) => setErasing((was) => was && { ...was, open })}
        title={m.rejected_delete_title({ kind: m.record_photo_viewer() })}
        cancelLabel={m.common_cancel()}
        actions={[
          {
            label: m.rejected_delete(),
            onClick: () => {
              if (erasing === undefined) return;
              tileFocus.leave(erasing.id);
              add.forget(erasing.id);
              void sync.erasePhoto(erasing.id);
              setErasing({ ...erasing, open: false });
            },
          },
        ]}
      />
    </section>
  );
}
