import { Duration } from "effect";
import { Fade, ImageFade } from "~/shared/ui/motion/index.ts";
import { animate } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlanCountLine, useFirstOpening, type PlanCounts } from "~/entities/insight/index.ts";
import { EmotionFaceById, PhotoThumb, useEmotions } from "~/entities/day-record/index.ts";
import { DONE_STICKER } from "~/entities/plan-item/index.ts";
import { RoutineDot, useMonthRoutineStickers } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { lastDayOf, partsOf, type YearMonth } from "~/shared/lib/dates.ts";
import { characters } from "~/shared/brand/index.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import { AcornSticker, StickerDisc } from "~/shared/ui/art/index.ts";
import { AppBar, Card, FullLayer, MemoriesStack, ReadError, Skeleton } from "~/shared/ui/index.ts";
import { tiltOf, useReducedMotion } from "~/shared/ui/motion/index.ts";
import type { Category } from "~/shared/api/index.ts";
import type { RoutineColor } from "@nabom/domain";
import { useHeldInsight } from "../model/use-held-photos.ts";
import { AlbumPhotoAdd, useAlbumSheet } from "./album-photo-add.tsx";

/** The most stickers the pile draws: a month holds a few dozen, and the pile is a picture, not a count. */
const PILE = 36;
/** The most stickers of one routine color the pile draws. */
const PILE_COLOR = 12;
/** The pair jumps once, 400ms (docs/design/system/motion.md: 기뻐 뛰기), after the page has come in (it slides in 200ms). */
const JUMP = { duration: 0.4, ease: "easeOut" } as const;
const SETTLE = Duration.millis(200);

type Done = ReadonlyArray<{ readonly key: string; readonly category: Category }>;

type Heap = ReadonlyArray<{ readonly key: string; readonly color: RoutineColor }>;

/** The month's routine stickers, heaped by color: each color is one run of the pile. */
const heapsOf = (
  byDay: ReturnType<typeof useMonthRoutineStickers>["byDay"],
): ReadonlyArray<Heap> => {
  const heaps = new Map<RoutineColor, Array<Heap[number]>>();
  for (const stickers of byDay.values())
    for (const sticker of stickers) {
      const heap = heaps.get(sticker.color) ?? [];
      heap.push({ key: sticker.id, color: sticker.color });
      heaps.set(sticker.color, heap);
    }
  return [...heaps.values()].map((heap) => heap.slice(0, PILE_COLOR));
};

function Pile({
  done,
  bonus,
  month,
}: {
  readonly done: Done;
  readonly bonus: number;
  readonly month: YearMonth;
}) {
  const { byDay } = useMonthRoutineStickers(month);
  const heaps = useMemo(() => heapsOf(byDay), [byDay]);
  const shown = done.slice(0, PILE);
  return (
    <div aria-hidden className="flex flex-wrap items-center justify-center px-margin">
      {shown.map((each) => (
        <span
          key={each.key}
          className="-m-0.5 inline-flex"
          style={{ transform: `rotate(${tiltOf(each.key)}deg)` }}
        >
          <StickerDisc category={DONE_STICKER} size={28} />
        </span>
      ))}
      {heaps.flat().map((each) => (
        <span
          key={each.key}
          className="-m-0.5 inline-flex"
          style={{ transform: `rotate(${tiltOf(each.key)}deg)` }}
        >
          <RoutineDot color={each.color} size={28} />
        </span>
      ))}
      {Array.from({ length: Math.min(bonus, PILE) }, (_, index) => (
        <span
          key={`bonus-${index}`}
          className="-m-0.5 inline-flex"
          style={{ transform: `rotate(${tiltOf(`bonus-${index}`)}deg)` }}
        >
          <AcornSticker size={28} />
        </span>
      ))}
    </div>
  );
}

/** The top mood and the latest three photos of the month, read from the server; a failure shows in their place only. */
function MoodAndPhotos({ month }: { readonly month: YearMonth }) {
  const { insight, status, refetch } = useHeldInsight(month, ["moods", "photos"]);
  const { byId } = useEmotions();
  const body = () => {
    if (status === "error")
      return (
        <div className="px-margin">
          <ReadError title={m.growth_month_page_load_title()} onRetry={refetch} />
        </div>
      );
    if (insight === undefined)
      return <Skeleton aria-hidden className="mx-margin h-48 rounded-group" />;
    const top = insight.topMood;
    const photos = insight.photos ?? [];
    if (top === undefined && photos.length === 0) return null;
    /* the month's face and its latest photos on one card: the face at the left, the photos as a pile at the right */
    return (
      <Card variant="flat" className="mx-margin flex-row items-center justify-center gap-6 p-4">
        {top !== undefined && (
          <div className="flex flex-col items-center gap-1">
            <EmotionFaceById emotionId={top} size={64} />
            <span className="text-label text-muted-foreground">{byId.get(top)?.name}</span>
          </div>
        )}
        {photos.length > 0 && (
          <MemoriesStack
            label={m.growth_month_page_photos({ count: photos.length })}
            className="w-36"
            pictures={photos.map((photo) => (
              <PhotoThumb key={photo.id} photoId={photo.id} size="fill" className="h-full" />
            ))}
          />
        )}
      </Card>
    );
  };
  const state =
    status === "error"
      ? "error"
      : insight === undefined
        ? "pending"
        : (insight.topMood !== undefined || (insight.photos?.length ?? 0) > 0) && "content";
  return (
    <Fade fit face={state}>
      {body()}
    </Fade>
  );
}

/**
 * The red panda and the squirrel as a pair, 64px, beside the line that is the same whatever the month was. On the first opening
 * of the month's page the red panda jumps once, after the page has settled (not while it slides in), and never when motion
 * is reduced; it wears the jumping picture only while it jumps.
 */
function Pair({ first }: { readonly first: boolean }) {
  const reduce = useReducedMotion();
  const jumper = useRef<HTMLImageElement>(null);
  const [jumping, setJumping] = useState(false);
  const moving = first && !reduce;
  useEffect(() => {
    if (!moving) return;
    let controls: ReturnType<typeof animate> | undefined;
    const cancel = afterDelay(SETTLE, () => {
      if (jumper.current === null) return;
      setJumping(true);
      controls = animate(jumper.current, { y: [0, -12, 0] }, JUMP);
      void controls.then(() => setJumping(false));
    });
    return () => {
      cancel();
      controls?.stop();
    };
  }, [moving]);
  return (
    <div className="flex items-center justify-center gap-3 px-margin">
      <div
        role="img"
        aria-label={m.growth_month_page_pair()}
        className="flex shrink-0 items-end gap-1"
      >
        {/* the files' own sizes hold their places, so neither the two nor the words beside them move as they come */}
        <ImageFade
          src={characters.squirrel.sit}
          width={250}
          height={256}
          alt=""
          className="h-16 w-auto"
        />
        <ImageFade
          ref={jumper}
          src={jumping ? characters.redPanda.jump : characters.redPanda.sit}
          width={jumping ? 260 : 235}
          height={256}
          alt=""
          className="h-16 w-auto"
        />
      </div>
      <p className="hand text-title text-foreground">{m.growth_month_page_green()}</p>
    </div>
  );
}

function MonthPage({
  month,
  counts,
  doneStickers,
  onClose,
}: {
  readonly month: YearMonth;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
  readonly onClose: () => void;
}) {
  const first = useFirstOpening(month);
  const sheet = useAlbumSheet();
  return (
    <div className="flex min-h-dvh flex-col gap-5 pb-8">
      <AppBar
        title={m.growth_month_page_title({ month: partsOf(`${month}-01`).month })}
        backLabel={m.common_close()}
        onBack={onClose}
      />
      <Pile done={doneStickers} bonus={counts.bonus} month={month} />
      <PlanCountLine counts={counts} large className="justify-center px-margin" />
      {/* this page has no card of a day: its head line always speaks of the chosen one */}
      <AlbumPhotoAdd initialDay={lastDayOf(month)} onOpenSheet={sheet.show} />
      {sheet.sheet}
      <MoodAndPhotos month={month} />
      <Pair first={first} />
    </div>
  );
}

/**
 * The page of a month that is over, as a full-screen layer over the calendar (the way a day's page is): the month's
 * stickers, its one line, its top mood and latest photos, the pair, and under them one line that is the same whatever
 * the month was.
 */
export function MonthPageLayer({
  month,
  open,
  onClose,
  counts,
  doneStickers,
}: {
  readonly month: YearMonth;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly counts: PlanCounts;
  readonly doneStickers: Done;
}) {
  return (
    <FullLayer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      aria-label={m.growth_month_page_title({ month: partsOf(`${month}-01`).month })}
      className="h-dvh w-full overflow-y-auto overscroll-contain bg-background outline-none [scroll-padding-top:calc(var(--spacing-appbar)+env(safe-area-inset-top)+var(--space-margin))]"
    >
      <div className="mx-auto min-h-dvh max-w-md outline-none">
        <MonthPage month={month} counts={counts} doneStickers={doneStickers} onClose={onClose} />
      </div>
    </FullLayer>
  );
}
