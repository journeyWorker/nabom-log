import { byPlace } from "@nabom/domain";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import {
  useDayPhotoStatus,
  usePhotoActions,
  type PhotoCause,
  type PhotoReplaced,
} from "~/shared/outbox/index.ts";
import { encodeJsonSync } from "~/shared/runtime/index.ts";
import { IconChevronRight, IconPhoto } from "~/shared/ui/art/index.ts";
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  DrawerTitle,
  FilePick,
  Pressable,
} from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useAddPhotos } from "../../model/use-add-photos.ts";
import { useDayPhotos } from "../../model/use-reads.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { dayTiles, type DayTile } from "./day-tiles.ts";

export interface PhotoSheetProps {
  readonly date: LocalDate;
  /** The photo it is open on; closed while `undefined`. */
  readonly openId: string | undefined;
  /** `다음 사진` and `첫 사진` ask for another photo of the day; `undefined` closes it. */
  readonly onOpenId: (id: string | undefined) => void;
  /** `다른 사진 고르기` was kept: `to` stands where `from` stood. */
  readonly onReplaced: (from: string, to: string) => void;
  /** `지우기` was confirmed, told while `id` is still drawn: the screen finds where the focus goes. */
  readonly onErase: (id: string) => void;
  /**
   * Something was done with the photo (`다시 해보기`, `다시 보내기`, `다른 사진 고르기`, `지우기`) and the sheet has
   * gone: the screen moves the focus to it, or, once it is erased, to what `onErase` found.
   */
  readonly onActed: (photo: { readonly id: string; readonly order: number }) => void;
}

/** Why, in words; a refusal has the server's own (`status.reason`). */
const WHY: Readonly<Record<PhotoCause, () => string>> = {
  send: m.record_photo_why_upload,
  read: m.record_photo_why_read,
  format: m.record_photo_why_format,
  size: m.record_photo_why_size,
  storage: m.record_photo_why_storage,
  other: m.record_photo_why_other,
  closed: m.record_photo_why_closed,
  expired: m.rejected_expired,
  refused: m.record_rejected_photo_invalid,
};

/** The failure the sheet speaks of, as it last was: it stays said though the photo goes up meanwhile. */
interface Shown {
  readonly id: string;
  readonly order: number;
  /** Where the photo stands among the day's, from 1. */
  readonly n: number;
  readonly why: PhotoCause;
  readonly retryable: boolean;
  readonly reason: string | undefined;
}

/** What of the sheet's two layers is still on the screen: each gives the focus back as it goes. */
interface Drawn {
  sheets: number;
  question: boolean;
}

/** Tells that the sheet is on the screen and, once it has gone and given the focus back, that it is not. */
function Gone({ onCome, onGone }: { readonly onCome: () => void; readonly onGone: () => void }) {
  const came = useEffectEvent(onCome);
  const went = useEffectEvent(onGone);
  useEffect(() => {
    came();
    return () => {
      window.setTimeout(() => went());
    };
  }, []);
  return null;
}

/**
 * The day, and where the photo stands among the day's. Before the day's photos are read the number is not known and is
 * not said; its room is kept all the same, so the sheet is as tall when it is.
 */
function SheetPlace({
  date,
  n,
  known,
}: {
  readonly date: string;
  readonly n: number;
  readonly known: boolean;
}) {
  const whole = m.record_photo_sheet_place({ date, n });
  return (
    <p className="tabular relative text-caption text-muted-foreground">
      {known ? (
        whole
      ) : (
        <>
          <span aria-hidden className="invisible">
            {whole}
          </span>
          <span className="absolute inset-0">{date}</span>
        </>
      )}
    </p>
  );
}

/**
 * Why one photo did not get on, and what can be done with it. The first thing that can help is the green button: another
 * try where one can (`다시 해보기`, or `다시 보내기` for what the server will take again), else another photo in the same
 * place. `지우기` asks once more. When the day has more failures the last line goes to the next, and it stays where it is
 * as the sheet's height changes. A photo that has meanwhile gone up, or was taken off in another window, is left alone:
 * a press then only closes.
 */
export function PhotoSheet({
  date,
  openId,
  onOpenId,
  onReplaced,
  onErase,
  onActed,
}: PhotoSheetProps) {
  const { places } = useDayPhotoStatus(date);
  const { photos, known } = useDayPhotos(date);
  const actions = usePhotoActions();
  const add = useAddPhotos(date);
  const [asking, setAsking] = useState(false);
  const [erasing, setErasing] = useState(false);
  /* the photo another one is being kept for: nothing of it is pressed meanwhile */
  const [keeping, setKeeping] = useState<string | undefined>(undefined);

  const tiles = dayTiles(photos, places);
  const index = tiles.findIndex((each) => each.id === openId);
  const tile = tiles[index];
  const status = tile?.status;
  const failures = tiles.filter((each) => each.status?.kind === "failed");
  const now: Shown | undefined =
    tile !== undefined && status?.kind === "failed"
      ? {
          id: tile.id,
          order: tile.order,
          n: index + 1,
          why: status.why,
          retryable: status.retryable,
          reason: status.reason,
        }
      : undefined;
  const [held, setHeld] = useState(now);
  if (now !== undefined && encodeJsonSync(now) !== encodeJsonSync(held)) setHeld(now);
  const shown = now ?? (held?.id === openId ? held : undefined);
  const stale = status === undefined || status.kind === "sent";
  /* it has gone up meanwhile, and the sheet stops saying it did not (one taken off in another window has no tile) */
  const up =
    tile !== undefined &&
    (status?.kind === "sent" || (status === undefined && tile.photo?.waiting !== true));
  if (openId === undefined && asking) setAsking(false);
  /* whether this opening has the line to the other failures: settled as it opens, so none comes or goes by itself */
  const [lined, setLined] = useState<boolean>();
  if (openId === undefined && lined !== undefined) setLined(undefined);
  if (lined === undefined && now !== undefined) setLined(failures.length > 1);
  const open = openId !== undefined && shown !== undefined && !asking;

  /* what a later answer (the pick kept, the sheet gone) is told to: the screen as it is then */
  const latest = useRef({ openId, onOpenId, onReplaced, onActed });
  useLayoutEffect(() => {
    latest.current = { openId, onOpenId, onReplaced, onActed };
  });
  /* the line to the next goes out from under the focus when there is nowhere left to go: the sheet's first button has it */
  const toNext = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const line = toNext.current;
    if (line?.disabled === true && document.activeElement === line)
      line.parentElement?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  });
  const after = useRef<(() => void) | undefined>(undefined);
  const there = useRef<Drawn>({ sheets: 0, question: false });
  /* what was pressed to open it, for the one case the sheet cannot give the focus back itself: after `취소` of `지우기` */
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (openId === undefined) return;
    if (opener.current === null && document.activeElement instanceof HTMLElement)
      opener.current = document.activeElement;
  }, [openId]);
  const gone = useRef(() => {
    /* whichever layer goes last: one still going would take the focus back from where the screen puts it */
    if (there.current.sheets > 0 || there.current.question) return;
    const next = after.current;
    after.current = undefined;
    /* nothing waits, and the sheet is to stay open */
    if (next === undefined && latest.current.openId !== undefined) return;
    const was = opener.current;
    opener.current = null;
    if (next !== undefined) next();
    else if (document.activeElement === document.body && was?.closest("[inert]") === null)
      was.focus({ preventScroll: true });
  });

  /** Does it, closes, and tells the screen once the sheet has gone; a photo that is past it is left alone. */
  const act = ({ id, order }: Shown, run: (id: string) => void): void => {
    if (!stale) {
      run(id);
      after.current = () => latest.current.onActed({ id, order });
    }
    onOpenId(undefined);
  };

  const replaced = ({ id, order }: Shown, how: PhotoReplaced): void => {
    setKeeping(undefined);
    if (how === "unchanged") return;
    const to = how === "gone" ? id : how.by;
    if (to !== id) latest.current.onReplaced(id, to);
    const tell = () => latest.current.onActed({ id: to, order });
    if (latest.current.openId === id) {
      after.current = tell;
      latest.current.onOpenId(undefined);
    } else if (document.activeElement === document.body) tell();
  };

  const erase = ({ id, order }: Shown): void => {
    setErasing(true);
    onErase(id);
    void actions.erase(id).then((kept) => {
      setErasing(false);
      setAsking(false);
      if (!kept) return;
      opener.current = null;
      /* the sheet had gone for the question already: the screen is told when the question has gone too */
      after.current = () => latest.current.onActed({ id, order });
      latest.current.onOpenId(undefined);
    });
  };

  const drawn = () => {
    if (shown === undefined) return null;
    const busy = keeping === shown.id;
    const again =
      shown.why === "expired"
        ? "resend"
        : shown.retryable && shown.why !== "refused"
          ? "retry"
          : undefined;
    const main = again === undefined;
    /* where the last line goes: the next failure after this one on the day, else the first */
    const after = failures.find((each) => byPlace(each, shown) > 0);
    const to = after ?? failures[0];
    const goes = to !== undefined && to.id !== shown.id;
    /* from 0; none for one that is a failure no more, and then it has no number to say */
    const here = failures.findIndex((each) => each.id === shown.id);
    /* every failure's picture is drawn as the sheet opens and one is seen: the next is there at once */
    const pictured: ReadonlyArray<Pick<DayTile, "id" | "photo">> = failures.some(
      (each) => each.id === shown.id,
    )
      ? failures
      : [
          ...failures,
          tiles.find((each) => each.id === shown.id) ?? { id: shown.id, photo: undefined },
        ];
    return (
      <div className="flex flex-col gap-5">
        <Gone
          onCome={() => {
            there.current.sheets += 1;
          }}
          onGone={() => {
            there.current.sheets -= 1;
            gone.current();
          }}
        />
        <div className="flex items-start gap-4">
          <span className="relative block size-22 shrink-0 overflow-hidden rounded-chip bg-muted text-muted-foreground">
            {pictured.map((each) => (
              <span
                key={each.id}
                aria-hidden={each.id !== shown.id}
                className={cx(
                  "absolute inset-0 flex items-center justify-center bg-muted transition-opacity duration-fast motion-reduce:transition-none",
                  each.id !== shown.id && "opacity-0",
                )}
              >
                {/* a photo the device has no file of (never read, never made small) leaves the mark of a picture */}
                <IconPhoto size={28} />
                <span className="absolute inset-0">
                  <PhotoThumb
                    photoId={each.id}
                    size="fill"
                    waiting={each.photo === undefined || each.photo.waiting === true}
                    className="rounded-none bg-transparent"
                  />
                </span>
              </span>
            ))}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {/* both titles stand in one place, so it is as tall whichever is said; the other is neither seen nor read */}
            <DrawerTitle className="grid text-title font-bold break-keep">
              <span aria-hidden={up} className={cx("col-start-1 row-start-1", up && "invisible")}>
                {m.record_photo_sheet_title()}
              </span>
              <span aria-hidden={!up} className={cx("col-start-1 row-start-1", !up && "invisible")}>
                {m.record_photo_sheet_sent()}
              </span>
            </DrawerTitle>
            <Fade face={shown.id}>
              <div className="flex flex-col gap-1">
                <SheetPlace date={formatFullDate(date)} n={shown.n} known={known} />
                {/* the reason keeps its room once the photo is up: nothing moves that the person did not move */}
                <p className={cx("text-body break-keep", up && "invisible")}>
                  {shown.why === "refused" && shown.reason !== undefined
                    ? shown.reason
                    : WHY[shown.why]()}
                </p>
              </div>
            </Fade>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {again !== undefined && (
            <Button
              size="primary"
              className="w-full"
              disabled={busy}
              onClick={() => act(shown, again === "retry" ? actions.retry : actions.resend)}
            >
              {again === "retry" ? m.record_photo_retry() : m.rejected_resend()}
            </Button>
          )}
          {/* the one press that is waited for: it turns while the picked photo is read and kept */}
          <FilePick
            accept={["image/*"]}
            multiple
            onFilesChange={(files) => {
              setKeeping(shown.id);
              add.pick(files, { id: shown.id, done: (how) => replaced(shown, how) });
            }}
            render={
              <Button
                variant={main ? "default" : "outline"}
                size={main ? "primary" : "touch"}
                className="w-full"
                pending={busy}
                onClick={(event) => {
                  if (!stale) return;
                  event.preventDefault();
                  onOpenId(undefined);
                }}
              />
            }
          >
            {m.record_photo_choose_other()}
          </FilePick>
          <Button
            variant="destructive-text"
            size="touch"
            className="w-full"
            disabled={busy}
            onClick={() => {
              if (stale) return onOpenId(undefined);
              there.current.question = true;
              setAsking(true);
            }}
          >
            {m.record_photo_erase()}
          </Button>
        </div>
        {/* the sheet stands on its foot and its height goes with the reason: this is its last line, so a second press lands on it again */}
        {/* with nowhere left to go it keeps its place, unseen and unpressed */}
        {lined === true && (
          <Pressable
            ref={toNext}
            disabled={busy || !goes}
            onClick={() => onOpenId(to?.id)}
            className={cx(
              "tabular -my-2 flex min-h-target items-center justify-between border-t border-border text-label active:bg-accent disabled:pointer-events-none disabled:opacity-50",
              !goes && "invisible",
            )}
          >
            <span className={cx("text-muted-foreground", here < 0 && "invisible")}>
              {m.record_photo_sheet_position({ n: here + 1, total: failures.length })}
            </span>
            <span className="flex items-center gap-0.5 font-bold">
              {after === undefined ? m.record_photo_first() : m.record_photo_next()}
              <IconChevronRight size={16} />
            </span>
          </Pressable>
        )}
      </div>
    );
  };

  return (
    <>
      <BottomSheet open={open} onOpenChange={(next) => !next && onOpenId(undefined)}>
        {drawn()}
      </BottomSheet>
      <ConfirmDialog
        open={asking}
        onOpenChange={(next) => !next && !erasing && setAsking(false)}
        title={m.record_photo_erase_title()}
        detail={m.record_photo_erase_detail()}
        cancelLabel={m.common_cancel()}
        onClosed={() => {
          there.current.question = false;
          gone.current();
        }}
        actions={[
          {
            label: m.record_photo_erase(),
            pending: erasing,
            onClick: () => {
              if (shown === undefined) return;
              if (!stale) return erase(shown);
              /* it went up, or was taken off elsewhere, while the question stood: nothing is erased. Under one that went
                 up the sheet is there again and says so; with no photo left both go */
              setAsking(false);
              if (!up) onOpenId(undefined);
            },
          },
        ]}
      />
    </>
  );
}
