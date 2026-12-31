import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  DayPhotoAdd,
  dayTiles,
  photoName,
  PhotoSheet,
  PhotoStatusCell,
  PhotoStatusMark,
  PhotoThumb,
  PhotoViewer,
  useDayPhotos,
  useLargeText,
  useTileFocus,
  type DayPhoto,
  type DayTile,
} from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { onPhotoPlaceAsked, takePhotoPlace } from "~/shared/lib/day-place.ts";
import {
  useKeyboardUp,
  useOnline,
  useScrollEdges,
  useWindowClass,
} from "~/shared/lib/window/index.ts";
import { useDayPhotoStatus, usePhotoActions } from "~/shared/outbox/index.ts";
import { Pressable, showToast } from "~/shared/ui/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/** Narrower than a row's usual fade: at 360px, 8px off the status cell, two pictures are whole and the fade lies past them. */
const FADE_PX = 8;

/** One picture of the row: a press opens it large, or its failure; a place still being made has nothing to open. */
function Picture({
  tile,
  n,
  onOpen,
  onSheet,
}: {
  readonly tile: DayTile;
  readonly n: number;
  readonly onOpen: () => void;
  readonly onSheet: () => void;
}) {
  const failed = tile.status?.kind === "failed";
  const openable = tile.photo !== undefined || failed;
  const drawn = (
    <span className="relative block size-[44px]">
      {openable ? (
        <PhotoThumb
          photoId={tile.id}
          size={44}
          waiting={tile.photo === undefined || tile.photo.waiting === true}
        />
      ) : (
        <span className="block size-full rounded-chip bg-muted" />
      )}
      <PhotoStatusMark status={tile.status} size="thumb" />
    </span>
  );
  return openable ? (
    <Pressable
      aria-label={photoName(tile, n)}
      aria-haspopup={failed ? "dialog" : undefined}
      onClick={failed ? onSheet : onOpen}
      className="block rounded-chip"
    >
      {drawn}
    </Pressable>
  ) : (
    <span role="img" aria-label={m.record_photo_reducing()} className="block">
      {drawn}
    </span>
  );
}

/**
 * What stands beside `사진 추가`: the day's pictures scrolled sideways (`thumbs`), and the one thing they say, in a place
 * it keeps. A press opens a picture large (`떼기` and `사진 추가` in the layer, as in the look back) or the sheet of one
 * that did not get on. The row moves by itself only as it is first drawn (to what the app bar asked for, else to the
 * first failure), for a choice of the person's own, and for what they open: never for a late read.
 */
function DayPictures({
  date,
  picked,
  onPickDone,
  thumbs,
  large,
  row,
  onAsked,
}: {
  readonly date: LocalDate;
  /** The day photos were just chosen for, until the first of them is shown. */
  readonly picked: RefObject<LocalDate | undefined>;
  /** The choice is no longer waited for: it is shown, or it was for another day. */
  readonly onPickDone: () => void;
  readonly thumbs: boolean;
  readonly large: boolean;
  /** The line of the day's photos, `사진 추가` first in it. */
  readonly row: RefObject<HTMLDivElement | null>;
  /** The app bar asked for a photo of this day: the day is to show this line. */
  readonly onAsked: () => void;
}) {
  const { photos, status } = useDayPhotos(date);
  const { places, ready } = useDayPhotoStatus(date);
  const online = useOnline();
  const actions = usePhotoActions();
  const reduce = useReducedMotion();
  /* until the device's places are read the pictures are not drawn, so nothing moves as they are */
  const tiles = ready ? dayTiles(photos, places) : [];
  const edges = useScrollEdges<HTMLUListElement>(tiles.length, FADE_PX);
  const focus = useTileFocus(edges.ref, () => row.current?.querySelector<HTMLElement>("button"));
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  const [sheetId, setSheetId] = useState<string | undefined>(undefined);
  const behavior: ScrollBehavior = reduce ? "auto" : "smooth";

  /* brings a picture to the start of the row; one that is all seen stays where it is unless `always` */
  const bring = (id: string | undefined, how: ScrollBehavior, always = false): void => {
    const list = edges.ref.current;
    const item = list?.querySelector<HTMLElement>(`:scope > [data-tile="${id}"]`);
    if (list == null || item == null) return;
    const seen =
      item.offsetLeft >= list.scrollLeft &&
      item.offsetLeft + item.offsetWidth <= list.scrollLeft + list.clientWidth;
    if (always || !seen)
      list.scrollTo({
        left: item.offsetLeft - Number.parseFloat(getComputedStyle(list).paddingLeft || "0"),
        behavior: how,
      });
  };

  /* the pictures drawn before: one that was not among them after a choice is one just chosen */
  const before = useRef<ReadonlySet<string>>(undefined);
  const drawn = ready && (status !== "pending" || !online);
  useLayoutEffect(() => {
    if (!drawn) return;
    const was = before.current;
    before.current = new Set(tiles.map((tile) => tile.id));
    if (was === undefined) {
      const asked = takePhotoPlace(date);
      if (asked !== undefined) onAsked();
      bring(asked ?? tiles.find((tile) => tile.status?.kind === "failed")?.id, "auto");
      return;
    }
    if (picked.current !== date) {
      onPickDone();
      return;
    }
    const chosen = tiles.find(
      (tile) => !was.has(tile.id) && (tile.photo === undefined || tile.photo.waiting === true),
    );
    if (chosen === undefined) return;
    onPickDone();
    bring(chosen.id, behavior, true);
  });

  const asked = useEffectEvent((day: LocalDate): void => {
    /* before the first drawing the request waits for it */
    if (day !== date || before.current === undefined) return;
    const id = takePhotoPlace(date);
    if (id === undefined) return;
    onAsked();
    bring(id, behavior);
  });
  useEffect(() => onPhotoPlaceAsked((request) => asked(request.date)), []);

  const openSheet = (id: string | undefined): void => {
    setSheetId(id);
    bring(id, behavior);
  };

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
    <>
      {thumbs && (
        <ul
          ref={edges.ref}
          onScroll={edges.onScroll}
          style={edges.style}
          data-slot="day-photos"
          className="relative -m-1 flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain p-1 [scrollbar-width:none]"
        >
          {tiles.map((tile, index) => (
            <li
              key={tile.id}
              data-tile={tile.id}
              data-order={tile.order}
              tabIndex={-1}
              className="shrink-0 rounded-chip outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Picture
                tile={tile}
                n={index + 1}
                onOpen={() => setOpenId(tile.id)}
                onSheet={() => openSheet(tile.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {/* with large letters the cell has a line of its own, whether it says something or not */}
      <div className={large ? "w-full shrink-0" : "ml-2 w-30 shrink-0"}>
        <PhotoStatusCell
          date={date}
          place="row"
          onOpenSheet={openSheet}
          onRetry={(id) => {
            const tile = tiles.find((each) => each.id === id);
            if (tile === undefined) return;
            bring(id, behavior);
            focus.stay(tile);
          }}
        />
      </div>
      <PhotoSheet
        date={date}
        openId={sheetId}
        onOpenId={openSheet}
        /* the new photo is drawn in the old one's place */
        onReplaced={() => undefined}
        onErase={focus.leave}
        onActed={(photo) => {
          bring(photo.id, behavior);
          focus.stay(photo);
        }}
      />
      {thumbs && (
        <PhotoViewer
          date={date}
          photos={photos}
          openId={openId}
          onOpenId={setOpenId}
          onDetach={detach}
        />
      )}
    </>
  );
}

/**
 * The line of the day's photos under its date: `사진 추가`, with `thumbs` the day's pictures beside it, and what they say.
 * It is one height whatever it holds, two lines of it with large letters. It gives the week strip and the writing line
 * their room while the keyboard is up, without ending a photo pick; in the one scroll of a phone (`thumbs` under 600px)
 * it stands, as folding it there would slide the line that is written in.
 */
export function DayPhotoRow({
  date,
  thumbs = false,
  onAsked,
}: {
  readonly date: LocalDate;
  readonly thumbs?: boolean;
  readonly onAsked: () => void;
}) {
  const typing = useKeyboardUp();
  const { size } = useWindowClass();
  const large = useLargeText();
  const folded = typing && !(thumbs && size === "compact");
  const picked = useRef<LocalDate | undefined>(undefined);
  const row = useRef<HTMLDivElement>(null);
  return (
    <div
      data-arrive
      data-slot="day-photo-line"
      inert={folded}
      className={cx(
        "grid shrink-0 transition-[grid-template-rows,opacity] duration-base ease-enter motion-reduce:transition-none",
        thumbs && "grid-cols-1",
        folded ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
      )}
    >
      <div className={cx("min-h-0", thumbs && "min-w-0", folded && "overflow-clip")}>
        {/* one tree with and without the pictures, so a fold of the window keeps a pick that is under way; the choosers in it (the layers' too) are what `change` comes from */}
        <div
          ref={row}
          onChange={() => {
            picked.current = date;
          }}
          className={cx(
            "mx-margin mb-[8px] flex items-center",
            large ? "h-[88px] flex-wrap content-start" : "h-target",
          )}
        >
          <DayPhotoAdd date={date} className={thumbs ? "mr-2 w-24 shrink-0" : "w-28 shrink-0"} />
          <DayPictures
            key={date}
            date={date}
            picked={picked}
            onPickDone={() => {
              picked.current = undefined;
            }}
            thumbs={thumbs}
            large={large}
            row={row}
            onAsked={onAsked}
          />
        </div>
      </div>
    </div>
  );
}
