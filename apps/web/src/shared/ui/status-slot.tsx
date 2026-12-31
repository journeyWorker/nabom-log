import { Duration } from "effect";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ReadFailure } from "../api/index.ts";
import { m } from "../i18n/index.ts";
import { cx } from "../lib/classes/index.ts";
import { afterDelay } from "../runtime/index.ts";
import { IconAlert, IconInfo, IconWifiOff } from "./art/index.ts";
import { BottomSheet } from "./bottom-sheet.tsx";
import { DrawerTitle } from "./bottom-sheet.tsx";
import { Fade } from "./motion/fade.tsx";
import { Button } from "./waiting-button.tsx";

/**
 * The status slot: where the app says what is true about the device (no connection, records not yet sent, records the
 * server refused, a sign-out the server has not heard, an app out of date) without moving anything. It is a place of
 * its own in the head (`AppBar`), 44px by 44px whether it says something or not, so a status that comes, changes or goes
 * moves no title, no action and nothing in the body: the rule is that no status is drawn in the flow of the screen.
 * (A band under the head moved the body down by its height and was taken out for that; a floating one covered the
 * line that was about to be pressed.)
 *
 * What it draws is the one most important status now, as Avara's `live-pulse-pill`: a pill of the card's face with a
 * disc in the colour role of the status and its mark, the number of records on it when the status has one, and a ring
 * that spreads from it only while writes are going up (`pulse`; no connection is a still disc, and reduced motion draws
 * no ring). When a lesser one stands beside it, a small dot says there is more. No time is put in it (D27).
 * It does not grow with the person's text size but for the number, which does up to 24px: the head is no wider for it.
 * Pressed, it opens a sheet with every status as a line; a status that stands alone and leads to a place goes there at
 * once (`StatusView.go`). The device's statuses are the same on every screen, so one
 * provider (`StatusProvider`, in the app shell) serves every head, a screen over another one included.
 */
export type StatusTone = "error" | "warning" | "info";

export interface StatusSummary {
  readonly tone: StatusTone;
  /** `offline` is the mark of no connection, `alert` the exclamation of a refusal (a shape of its own: not told from the others by colour alone); every other status has the plain `info` mark. */
  readonly mark: "offline" | "alert" | "info";
  /** The number of records of the status shown, when it has one. */
  readonly count?: number;
  /** There is a lesser status beside the one shown: the sheet has more lines. */
  readonly more: boolean;
  /** One sentence of everything that is true now: the name of the slot, and what a reader is told when it changes. */
  readonly label: string;
  /** Which statuses there are, and which time one of them happened: what a reader is told again when it changes, and not when a count does. */
  readonly key: string;
  /** Records are going up now (with a connection): the pill pulses. */
  readonly pulse?: boolean;
}

export interface StatusView {
  /** The status now; nothing when there is none and the slot is empty (the same size). */
  readonly summary: StatusSummary | undefined;
  /** The lines of the sheet; `close` shuts the sheet (a line that leads to another screen calls it). */
  readonly detail: (close: () => void) => ReactNode;
  /** The one status there is leads to its place: the press goes there, with no sheet between. */
  readonly go?: () => void;
  /**
   * A status that asks the person for one press and does not pass by itself (an app out of date that could not be drawn
   * again): the head says it in its free place (`StatusBubble`), not only in the sheet, with the press beside the words.
   */
  readonly prompt?: { readonly say: string; readonly press: string; readonly run: () => void };
}

const StatusContext = createContext<StatusView | undefined>(undefined);

/** The disc: the colour role's surface, its text, and for a warning the mark's own colour (the pairs of `Banner`). */
const DISC: Readonly<Record<StatusTone, string>> = {
  error: "bg-error text-error-foreground",
  warning: "bg-warning text-warning-mark",
  info: "bg-notice text-notice-foreground",
};

/** The ring that spreads from the disc while writes go up: the mark's own colour of the tone. */
const RING: Readonly<Record<StatusTone, string>> = {
  error: "border-destructive",
  warning: "border-warning-mark",
  info: "border-notice-foreground",
};

/** The number on it is the disc turned round: the text colour as the surface and the surface as the text. */
const COUNT: Readonly<Record<StatusTone, string>> = {
  error: "bg-error-foreground text-error",
  warning: "bg-warning-foreground text-warning",
  info: "bg-notice-foreground text-notice",
};

/**
 * Says the status to a reader once, when it changes: the words are in a live region that is not drawn, and a status
 * that stays says nothing more (the key is the statuses there are, so a count that goes up is not said again). A
 * refusal is an alert; the rest are polite. The region of the polite ones is there before it has words; an alert is
 * there while it has them (it is read as it appears).
 */
function LiveRegions({ summary }: { readonly summary: StatusSummary | undefined }) {
  const key = summary?.key;
  const [said, setSaid] = useState<{ key: string | undefined; text: string; urgent: boolean }>({
    key: undefined,
    text: "",
    urgent: false,
  });
  if (said.key !== key)
    setSaid({
      key,
      text: summary?.label ?? "",
      urgent: summary?.tone === "error",
    });
  return (
    <>
      <div role="status" data-slot="status-live" className="sr-only">
        {said.urgent ? "" : said.text}
      </div>
      {said.urgent && (
        // a new alert for each key: the same words are read again when it happened again
        <div key={said.key} role="alert" data-slot="status-live" className="sr-only">
          {said.text}
        </div>
      )}
    </>
  );
}

/** How long the bubble of a connection that has just gone stays. */
const BUBBLE = Duration.seconds(3);

/**
 * The one line said at the moment the connection goes: it is drawn inside the head, in the free place right of the
 * name and left of the status slot (`StatusBubble`, out of the flow: the head keeps its height and nothing moves), for
 * three seconds. It is for the moment of the change only: an app opened with no connection says nothing of the kind
 * (the slot and its sheet do). It is a status for a reader (the words are `role="status"`; the slot's own live region
 * says the shorter `연결이 없어요`).
 */
function useBubbleShown(offline: boolean): boolean {
  const [state, setState] = useState({ offline, shown: false });
  if (state.offline !== offline) setState({ offline, shown: offline });
  const { shown } = state;
  useEffect(() => {
    if (!shown) return undefined;
    return afterDelay(BUBBLE, () => setState((now) => ({ ...now, shown: false })));
  }, [shown]);
  return shown;
}

interface BubbleSeat {
  readonly shown: boolean;
  /** The head that says it: the one that came last (a layer or a page over the others), so the line is said once and where it is seen. */
  readonly top: string | undefined;
  readonly claim: (id: string) => () => void;
}

const BubbleContext = createContext<BubbleSeat | undefined>(undefined);

/**
 * The head's place for the line of the moment the connection goes: it fills what the name leaves of the head (put it
 * between the name and `StatusSlot`), says nothing when it is not that moment or when another head is over this one,
 * and draws the words at the right end of its place.
 * A place under 6.5rem (104px) (the head is full: a long name, all the controls) draws nothing, a sliver says nothing; from 17rem the whole sentence, between the first words only; the words stay
 * for a reader, as the slot's own words do. It takes no press and holds no room: the words are over empty room of the head,
 * never over the name or a control. A status that asks for a press (`StatusView.prompt`) is drawn in the same place and
 * stays until it is answered: the sentence where there is room, and the press, a 44px button, always.
 */
export function StatusBubble() {
  const view = useContext(StatusContext);
  const seat = useContext(BubbleContext);
  const id = useId();
  const claim = seat?.claim;
  useEffect(() => claim?.(id), [claim, id]);
  const prompt = view?.prompt;
  const mine = seat?.top === id;
  return (
    <div
      data-slot="status-bubble-place"
      className="@container relative min-w-0 flex-1 self-stretch"
    >
      <Fade
        face={!mine ? false : prompt !== undefined ? "prompt" : seat?.shown === true && "offline"}
        className="size-full"
      >
        {prompt !== undefined ? (
          <button
            type="button"
            data-slot="status-prompt"
            onClick={prompt.run}
            className="absolute top-1/2 right-0 flex h-11 w-max max-w-full -translate-y-1/2 items-center gap-2 overflow-hidden rounded-full border border-border bg-card pr-4 pl-3 text-label text-foreground shadow-raised outline-none before:size-2 before:shrink-0 before:rounded-full before:bg-warning-mark before:content-[''] focus-visible:ring-2 focus-visible:ring-ring active:opacity-80 @max-[6.5rem]:hidden"
          >
            {/* the pill's still dot (drawn before the words), then the sentence where the head has room, the press always (a place under 6.5rem draws nothing: the slot and its sheet say it) */}
            <span className="hidden @min-[17rem]:inline">{prompt.say}</span>
            <span className="font-bold whitespace-nowrap underline underline-offset-2">
              {prompt.press}
            </span>
          </button>
        ) : (
          <span
            role="status"
            data-slot="status-bubble"
            className="pointer-events-none absolute top-1/2 right-0 flex w-max max-w-full -translate-y-1/2 items-center overflow-hidden rounded-full border border-border bg-card pl-3 shadow-raised before:size-2 before:shrink-0 before:rounded-full before:bg-warning-mark before:content-[''] @max-[6.5rem]:sr-only"
          >
            {/* the pill's still dot (drawn before the words; no connection is not a going); the whole sentence where it fits, where the head has less room only its first words, whole (`연결이 없어요`), never a sentence cut in the middle: the rest is in the status sheet */}
            <span className="hidden py-2 pr-4 pl-2 text-center text-label text-foreground @min-[17rem]:block">
              {m.sync_offline_moment()}
            </span>
            <span className="block py-2 pr-3 pl-2 text-center text-label whitespace-nowrap text-foreground @min-[17rem]:hidden">
              {m.sync_offline()}
            </span>
          </span>
        )}
      </Fade>
    </div>
  );
}

/** Serves the status to every head under it, and says it to a reader when it changes. */
export function StatusProvider({
  view,
  children,
}: {
  readonly view: StatusView;
  readonly children: ReactNode;
}) {
  const shown = useBubbleShown(view.summary?.key.split("|").includes("offline") === true);
  const [heads, setHeads] = useState<ReadonlyArray<string>>([]);
  const claim = useCallback((id: string) => {
    setHeads((now) => [...now, id]);
    return () => setHeads((now) => now.filter((each) => each !== id));
  }, []);
  const seat = useMemo(
    (): BubbleSeat => ({ shown, top: heads.at(-1), claim }),
    [shown, heads, claim],
  );
  return (
    <StatusContext value={view}>
      <BubbleContext value={seat}>
        <LiveRegions summary={view.summary} />
        {children}
      </BubbleContext>
    </StatusContext>
  );
}

/** The head's place for the status: always there, 44px by 44px, empty when there is none (or no provider: a screen that is drawn before the app is). */
export function StatusSlot() {
  const view = useContext(StatusContext);
  const [open, setOpen] = useState(false);
  const summary = view?.summary;
  return (
    <div data-slot="status-slot" className="relative -mx-1 size-target shrink-0">
      <Fade face={summary !== undefined && "status"} className="size-full">
        {summary !== undefined && (
          <Button
            variant="ghost"
            size="icon-touch"
            aria-label={summary.label}
            aria-haspopup={view?.go === undefined ? "dialog" : undefined}
            onClick={view?.go ?? (() => setOpen(true))}
            /* 44px at any text size, as its place is: `size-11` grows with the text and pushes the circle off it */
            className="group/slot relative size-target"
          >
            <span
              aria-hidden
              data-slot="status-pill"
              className="relative flex size-[36px] items-center justify-center rounded-full border border-border bg-card transition-transform duration-100 ease-out group-active/slot:scale-95 motion-reduce:transition-none"
            >
              {summary.pulse === true && (
                <span
                  data-slot="status-pulse"
                  className={cx(
                    "absolute inset-[4px] animate-ripple rounded-full border-2 motion-reduce:hidden",
                    RING[summary.tone],
                  )}
                />
              )}
              <span
                data-slot="status-disc"
                className={cx(
                  "relative flex size-mark items-center justify-center rounded-full",
                  DISC[summary.tone],
                )}
              >
                <Fade inline face={summary.mark} className="size-[18px]">
                  {summary.mark === "offline" ? (
                    <IconWifiOff size={18} />
                  ) : summary.mark === "alert" ? (
                    <IconAlert size={18} />
                  ) : (
                    <IconInfo size={18} />
                  )}
                </Fade>
              </span>
            </span>
            <Fade
              inline
              face={summary.count === undefined ? false : String(summary.count)}
              className="pointer-events-none absolute! top-0 right-0 min-w-[min(1.25rem,24px)]"
            >
              <span
                aria-hidden
                data-slot="status-count"
                className={cx(
                  "tabular flex h-[min(1.25rem,24px)] min-w-[min(1.25rem,24px)] items-center justify-center rounded-full px-1 text-[min(0.75rem,16px)] leading-none font-bold",
                  COUNT[summary.tone],
                )}
              >
                {summary.count}
              </span>
            </Fade>
            <Fade
              inline
              face={summary.more && "more"}
              className="pointer-events-none absolute! right-1 bottom-1 size-2"
            >
              <span
                aria-hidden
                data-slot="status-more"
                className="block size-2 rounded-full bg-foreground ring-2 ring-background"
              />
            </Fade>
          </Button>
        )}
      </Fade>
      {view !== undefined && (
        <BottomSheet open={open} onOpenChange={setOpen}>
          <DrawerTitle className="pb-2 text-title font-bold">{m.sync_status_title()}</DrawerTitle>
          <Fade face={summary === undefined ? "empty" : "detail"}>
            {summary === undefined ? (
              <p className="text-label text-muted-foreground">{m.sync_status_none()}</p>
            ) : (
              view.detail(() => setOpen(false))
            )}
          </Fade>
        </BottomSheet>
      )}
    </div>
  );
}

interface StaleMarks {
  readonly add: (failure: ReadFailure) => () => void;
}

const StaleContext = createContext<StaleMarks | undefined>(undefined);
const StaleSeenContext = createContext<ReadFailure | undefined>(undefined);

const NO_MARKS: Readonly<Record<ReadFailure, number>> = { unreachable: 0, refused: 0 };

/** Keeps the count of the screens that say they are showing what was last seen, by why; `useStaleSeen` is the why of them. */
export function StaleMarkProvider({ children }: { readonly children: ReactNode }) {
  const [marks, setMarks] = useState(NO_MARKS);
  const add = useCallback((failure: ReadFailure) => {
    setMarks((count) => ({ ...count, [failure]: count[failure] + 1 }));
    return () => setMarks((count) => ({ ...count, [failure]: count[failure] - 1 }));
  }, []);
  const value = useMemo(() => ({ add }), [add]);
  /* no answer at all is said first: a screen the server refused beside it is read again with the connection */
  const seen = marks.unreachable > 0 ? "unreachable" : marks.refused > 0 ? "refused" : undefined;
  return (
    <StaleContext value={value}>
      <StaleSeenContext value={seen}>{children}</StaleSeenContext>
    </StaleContext>
  );
}

/** Why a screen now says that what it draws was last seen (no answer came, or the server answered with a failure); nothing when none says so. */
export const useStaleSeen = (): ReadFailure | undefined => useContext(StaleSeenContext);

/**
 * A screen says, for as long as `stale` names why, that what it draws is what was last seen: no answer came
 * (`unreachable`: no connection) or the server answered with a failure (`refused`). The status slot carries it (a
 * warning that names which of the two, and the line in its sheet), and the screen draws nothing of its own.
 */
export function useStaleMark(stale: ReadFailure | undefined): void {
  const marks = useContext(StaleContext);
  const add = marks?.add;
  useEffect(() => (stale === undefined ? undefined : add?.(stale)), [stale, add]);
}
