import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import {
  DayPhotoAdd,
  PhotoThumb,
  PhotoViewer,
  useDayPhotos,
  useRecordActions,
} from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useKeyboardUp, useScrollEdges, useWindowClass } from "~/shared/lib/window/index.ts";
import { Pressable, showToast } from "~/shared/ui/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** Narrower than a row's usual fade: at 360px two pictures are whole and the fade lies on what is past them. */
const FADE_PX = 16;

/**
 * The day's pictures, scrolled sideways, a press opening the one pressed large (`떼기` and `사진 추가` in the layer, as
 * in the look back), and the place held for what the row says of them. The list is 4px larger than its pictures on every
 * side, so a focus ring is whole at its first and its last one.
 */
function DayThumbs({
  date,
  picked,
}: {
  readonly date: LocalDate;
  /** The day photos were just chosen for, until the first of them is shown. */
  readonly picked: RefObject<LocalDate | undefined>;
}) {
  const { photos } = useDayPhotos(date);
  const actions = useRecordActions();
  const reduce = useReducedMotion();
  const edges = useScrollEdges<HTMLUListElement>(photos, FADE_PX);
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  /* the pictures that were waiting to go up: one that was not among them after a choice is one just chosen */
  const waited = useRef<ReadonlySet<string>>(new Set());

  /* moved once, for the person's own choice: what a read brings, late or from another device, moves nothing */
  useLayoutEffect(() => {
    const before = waited.current;
    waited.current = new Set(photos.flatMap((photo) => (photo.waiting === true ? [photo.id] : [])));
    if (picked.current !== date) {
      picked.current = undefined;
      return;
    }
    const at = photos.findIndex((photo) => photo.waiting === true && !before.has(photo.id));
    const list = edges.ref.current;
    const first = list?.children[at];
    if (list === null || !(first instanceof HTMLElement)) return;
    picked.current = undefined;
    list.scrollTo({
      left: first.offsetLeft - Number.parseFloat(getComputedStyle(list).paddingLeft || "0"),
      behavior: reduce ? "auto" : "smooth",
    });
  }, [photos, date, picked, edges.ref, reduce]);

  const detach = ({ id, order }: (typeof photos)[number]): void => {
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
    <>
      <ul
        key={date}
        ref={edges.ref}
        onScroll={edges.onScroll}
        style={edges.style}
        data-slot="day-photos"
        className="relative -m-1 flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain p-1 [scrollbar-width:none]"
      >
        {photos.map((photo, index) => (
          <li key={photo.id} className="shrink-0">
            <Pressable
              aria-label={m.record_photo_open({ n: index + 1 })}
              onClick={() => setOpenId(photo.id)}
              className="block rounded-chip"
            >
              <PhotoThumb photoId={photo.id} size={44} waiting={photo.waiting === true} />
            </Pressable>
          </li>
        ))}
      </ul>
      {/* held empty: what the row will say of its pictures has its place (D40) */}
      <div data-slot="photo-status" className="h-target w-30 shrink-0" />
      <PhotoViewer
        date={date}
        photos={photos}
        openId={openId}
        onOpenId={setOpenId}
        onDetach={detach}
      />
    </>
  );
}

/**
 * The line of the day's photos under its date: `사진 추가`, and with `thumbs` the day's pictures beside it on one line of
 * one height, whatever it holds. It gives the week strip and the writing line their room while the keyboard is up, without
 * ending a photo pick; in the one scroll of a phone (`thumbs` under 600px) it stands, as folding it there would slide the
 * line that is written in.
 */
export function DayPhotoRow({
  date,
  noticeHost,
  thumbs = false,
}: {
  readonly date: LocalDate;
  readonly noticeHost: HTMLDivElement | null;
  readonly thumbs?: boolean;
}) {
  const typing = useKeyboardUp();
  const { size } = useWindowClass();
  const folded = typing && !(thumbs && size === "compact");
  const picked = useRef<LocalDate | undefined>(undefined);
  return (
    <div
      data-arrive
      inert={folded}
      className={cx(
        "grid shrink-0 transition-[grid-template-rows,opacity] duration-base ease-enter motion-reduce:transition-none",
        thumbs && "grid-cols-1",
        folded ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
      )}
    >
      <div className={cx("min-h-0", thumbs && "min-w-0", folded && "overflow-clip")}>
        {/* one tree with and without the pictures, so a fold of the window keeps a pick that is under way; the choosers in it (the layer's too) are what `change` comes from */}
        <div
          onChange={() => {
            picked.current = date;
          }}
          className={thumbs ? "mx-margin mb-2 flex h-target items-center" : "contents"}
        >
          <DayPhotoAdd
            date={date}
            className={thumbs ? "mr-2 w-24 shrink-0" : "mx-margin mb-2 w-28"}
            noticeHost={noticeHost}
          />
          {thumbs && <DayThumbs date={date} picked={picked} />}
        </div>
      </div>
    </div>
  );
}
