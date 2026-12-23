import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { useDayPhotoStatus, usePhotoActions, type PhotoSummary } from "~/shared/outbox/index.ts";
import { IconAlert, IconCheck } from "~/shared/ui/art/index.ts";
import { Badge, Button, Pressable } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useLargeText } from "./use-large-text.ts";

export interface PhotoStatusCellProps {
  readonly date: LocalDate;
  /**
   * Where it stands: `row` the day's photo row, `title` beside 돌아보기's `사진 & 일기`, `card` on an album card, `top`
   * the head line of the album and of `이 달의 한 장`.
   */
  readonly place: "row" | "title" | "card" | "top";
  /** It keeps its place and says nothing: another cell speaks of this day. */
  readonly quiet?: boolean | undefined;
  /** It was pressed: the sheet is to open on `id`, the first failure the cell speaks of. */
  readonly onOpenSheet: (id: string) => void;
  /** `다시 해보기` was pressed, `id` the first of the photos tried again: the screen moves the focus. */
  readonly onRetry: (id: string) => void;
}

type Failure = Extract<PhotoSummary, { readonly kind: "retry" | "failed" }>;
type Plain = Exclude<PhotoSummary, Failure>;

const plainWords = (said: Plain): string => {
  switch (said.kind) {
    case "waiting":
      return m.record_photo_status_waiting({ count: said.count });
    case "sending":
      return m.record_photo_status_sending({ count: said.count });
    case "sent":
      return m.record_photo_status_sent({ count: said.count });
    case "reducing": {
      /* `done` counts the ones made: the one being made now is the next */
      const at = { done: Math.min(said.done + 1, said.total), total: said.total };
      return said.slow ? m.record_photo_status_slow(at) : m.record_photo_status_reducing(at);
    }
    case "unsent":
      return m.record_unsent();
  }
};

/** The red pill, or on a narrow line the words alone, that opens the sheet on the first failure. */
function FailurePress({
  said,
  date,
  place,
  large,
  onOpen,
}: {
  readonly said: Failure;
  readonly date: LocalDate;
  readonly place: PhotoStatusCellProps["place"];
  readonly large: boolean;
  readonly onOpen: () => void;
}) {
  const card = place === "card";
  /* on a card the pictures are photos that did go up, so the pill itself has the `!`; so has the line of its own */
  const marked = card || (large && place !== "title");
  const rest = said.kind === "failed" && !(card && large);
  const words = rest
    ? m.record_photo_status_rest({ count: said.count })
    : large && (place === "row" || place === "top")
      ? m.record_photo_status_pill_long({ count: said.count })
      : m.record_photo_status_pill({ count: said.count });
  const pill = !rest || card;
  return (
    <Pressable
      aria-label={
        card
          ? m.record_photo_status_name_on({ date: formatShortWeekday(date), count: said.count })
          : m.record_photo_status_name({ count: said.count })
      }
      aria-haspopup="dialog"
      onClick={onOpen}
      className={cx(
        "group/count pointer-events-auto relative flex h-target min-w-target items-center",
        !pill && "w-full justify-end rounded-chip active:bg-accent",
      )}
    >
      {pill ? (
        <Badge
          variant="error"
          className={cx(
            "w-auto flex-1 gap-0.5 px-2 py-0 group-active/count:opacity-70 [&>svg]:size-4",
            large ? "h-target" : "h-[36px]",
            card && "shadow-raised",
          )}
        >
          {marked && <IconAlert size={16} />}
          {words}
        </Badge>
      ) : (
        <Badge variant="error-text" className="text-right break-keep whitespace-normal">
          {words}
        </Badge>
      )}
    </Pressable>
  );
}

/**
 * The one thing a day's photos say (`useDayPhotoStatus().summary`), in a place it keeps with nothing to say. It fills
 * what the screen gives it, 44px high; on a card only its buttons take a press, so the photo under its words opens.
 * A failure that another try may help is two presses (how many, which opens the sheet, and `다시 해보기`); any other
 * is the way to the sheet. A failure is read once by the app bar, so this reads the progress alone.
 */
export function PhotoStatusCell({
  date,
  place,
  quiet = false,
  onOpenSheet,
  onRetry,
}: PhotoStatusCellProps) {
  const { summary } = useDayPhotoStatus(date);
  const actions = usePhotoActions();
  const large = useLargeText();
  const said = quiet ? undefined : summary;
  /* only a failure names the photo the sheet opens on */
  const failure = said !== undefined && "first" in said ? said : undefined;
  const plain = said !== undefined && !("first" in said) ? said : undefined;
  const words = plain === undefined ? "" : plainWords(plain);
  const card = place === "card";
  /* `다시 해보기` takes no second press until what the cell says has changed */
  const now = failure === undefined ? "" : `${date} ${failure.kind} ${failure.count}`;
  const [asked, setAsked] = useState<string>();
  if (asked !== undefined && asked !== now) setAsked(undefined);
  return (
    <div data-slot="photo-status" className={cx("h-target w-full", card && "pointer-events-none")}>
      <span role="status" className="sr-only">
        {words}
      </span>
      <Fade face={said?.kind ?? false} className="size-full [&>div]:h-full">
        {/* what is taller than the place (two lines of large letters on a card) grows upwards */}
        <div className="flex h-full items-end justify-end gap-1">
          {failure !== undefined && (
            <FailurePress
              said={failure}
              date={date}
              place={place}
              large={large}
              onOpen={() => onOpenSheet(failure.first)}
            />
          )}
          {/* a card with large letters has no room for both: the sheet has `다시 해보기` first */}
          {failure?.kind === "retry" && !(card && large) && (
            <Button
              variant="outline"
              size="touch"
              pending={asked === now}
              onClick={() => {
                setAsked(now);
                actions.retryDay(date);
                onRetry(failure.first);
              }}
              /* the pill is 36px and its press 44px: the 4px over and under it are the button's own */
              className={cx(
                "pointer-events-auto relative text-caption font-bold [&_[role=presentation]]:hidden",
                large
                  ? "h-target px-3"
                  : "mb-1 h-[36px] w-18 px-0 after:absolute after:inset-x-0 after:-inset-y-1",
                card && "shadow-raised",
              )}
            >
              {m.record_photo_retry()}
            </Button>
          )}
          {plain !== undefined && (
            <span
              aria-hidden
              className={cx(
                "tabular flex items-center justify-end gap-1 text-right text-caption break-keep",
                card
                  ? cx(
                      "mb-1 min-h-7 rounded-control bg-card py-0.5 text-foreground shadow-raised",
                      large ? "px-1.5" : "px-2",
                    )
                  : "h-full text-muted-foreground",
                plain.kind === "sent" && "font-bold text-primary-text",
              )}
            >
              {plain.kind === "sent" && !(card && large) && (
                <IconCheck size={16} className="shrink-0" />
              )}
              {words}
            </span>
          )}
        </div>
      </Fade>
    </div>
  );
}
