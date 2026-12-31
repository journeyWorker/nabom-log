import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  DURATIONS,
  EASING,
  lastPersonMove,
  Roll,
  takePersonMove,
  useCarry,
  useReducedMotion,
} from "~/shared/ui/motion/index.ts";

/** What stands in a message where a number goes, so the words around the numbers are known whatever order a language puts them in. */
const SLOTS = ["\uE000", "\uE001"] as const;

interface Part {
  readonly key: "done" | "postponed" | "bonus";
  /** The message with {@link SLOTS} where its numbers are. */
  readonly text: string;
  readonly numbers: ReadonlyArray<number>;
}

const partsOf = (summary: DaySummary, ahead: boolean): ReadonlyArray<Part> => [
  ...(summary.total > 0
    ? [
        ahead
          ? {
              key: "done" as const,
              text: m.day_summary_planned({ total: SLOTS[0] }),
              numbers: [summary.total],
            }
          : {
              key: "done" as const,
              text: m.day_summary_done({ total: SLOTS[0], done: SLOTS[1] }),
              numbers: [summary.total, summary.done],
            },
      ]
    : []),
  ...(summary.postponed > 0
    ? [
        {
          key: "postponed" as const,
          text: m.day_summary_postponed({ count: SLOTS[0] }),
          numbers: [summary.postponed],
        },
      ]
    : []),
  ...(summary.bonus > 0
    ? [
        {
          key: "bonus" as const,
          text: m.day_summary_bonus({ count: SLOTS[0] }),
          numbers: [summary.bonus],
        },
      ]
    : []),
];

/** The message of a part with its numbers in it. */
const sayPart = (part: Part): string =>
  part.text.replace(new RegExp(`[${SLOTS.join("")}]`, "g"), (slot) =>
    String(part.numbers[SLOTS.indexOf(slot as (typeof SLOTS)[number])]),
  );

/** A piece of the line that is carried to its new place over `shift` when what is before it changes its length. */
function Piece({ shift, children }: { readonly shift: number; readonly children: ReactNode }) {
  const piece = useRef<HTMLSpanElement>(null);
  useCarry(piece, shift);
  return (
    <span ref={piece} className="inline-block whitespace-pre">
      {children}
    </span>
  );
}

/** The words of a part, with a rolling number where each number goes. */
function PartText({ part, shift }: { readonly part: Part; readonly shift: number }) {
  const pieces = part.text.split(new RegExp(`([${SLOTS.join("")}])`));
  return (
    <>
      {pieces.map((piece, index) => {
        if (piece === "") return null;
        const slot = SLOTS.indexOf(piece as (typeof SLOTS)[number]);
        const number = slot < 0 ? undefined : part.numbers[slot];
        return number === undefined ? (
          <Piece key={index} shift={shift}>
            {piece}
          </Piece>
        ) : (
          <Roll key={index} value={number} shift={shift} />
        );
      })}
    </>
  );
}

/** A part of the line: it comes clear over 200ms when it came with the person's write (`appear`), and is there at once otherwise. */
function PartView({
  part,
  index,
  shift,
  appear,
}: {
  readonly part: Part;
  readonly index: number;
  readonly shift: number;
  readonly appear: boolean;
}) {
  const view = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!appear) return;
    view.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], {
      duration: DURATIONS.base * 1000,
      easing: EASING.enter,
    });
  }, [appear]);
  return (
    <span ref={view} data-part={part.key} className="inline-block whitespace-pre">
      {index > 0 && <Piece shift={shift}>{" · "}</Piece>}
      <PartText part={part} shift={shift} />
    </span>
  );
}

/** A part that went with the person's write: it stays where it was for 150ms, thinning out, over the room that the parts after it take back. */
function LeavingPart({
  name,
  part,
  text,
  leftsRef,
  done,
}: {
  readonly name: string;
  readonly part: Part["key"];
  readonly text: string;
  /** Where each part of the line stood at its last draw. */
  readonly leftsRef: RefObject<ReadonlyMap<string, number>>;
  readonly done: (name: string) => void;
}) {
  const view = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = view.current;
    if (element === null || typeof element.animate !== "function") {
      done(name);
      return;
    }
    /* the line notes its places after this effect, so this is still where the part stood before it went */
    element.style.left = `${leftsRef.current.get(part) ?? 0}px`;
    const thinning = element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: DURATIONS.fast * 1000,
      easing: EASING.exit,
      fill: "forwards",
    });
    const gone = (): void => done(name);
    thinning.finished.then(gone, gone);
  }, [name, part, leftsRef, done]);
  return (
    <span ref={view} className="pointer-events-none absolute top-0 inline-block whitespace-pre">
      {text}
    </span>
  );
}

interface Leaving {
  readonly name: string;
  readonly part: Part["key"];
  readonly text: string;
}

/**
 * The line as it is drawn: each number is a `Roll`, each part is a span that comes clear in 200ms (and one that goes
 * thins out in 150ms where it was), the parts after it are carried over the same length, and the words after a number
 * that grew a digit are carried over 200ms. All of it is `transform` and `opacity` in Web Animations (the compositor's),
 * so a main thread that is busy does not make it longer. It is drawn once per `key` of its owner, so a change that does
 * not move is a new line.
 */
function Line({
  parts,
  shift,
  sentence,
  appear,
  leaving,
  done,
}: {
  readonly parts: ReadonlyArray<Part>;
  readonly shift: number;
  readonly sentence: string;
  readonly appear: ReadonlyArray<string>;
  readonly leaving: ReadonlyArray<Leaving>;
  readonly done: (name: string) => void;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const lefts = useRef(new Map<string, number>());
  /* where each part stands, for the one that goes to be drawn there while it thins out */
  useLayoutEffect(() => {
    for (const element of root.current?.querySelectorAll<HTMLElement>("[data-part]") ?? [])
      lefts.current.set(element.dataset["part"] ?? "", element.offsetLeft);
  });
  return (
    /* a quiet pill, 20px tall as the line it stands in: it has no width while there is nothing to say */
    <p
      className={`tabular block w-fit max-w-full truncate rounded-full bg-tile px-2 py-0.5 text-caption text-muted-foreground ${parts.length === 0 && leaving.length === 0 ? "hidden" : ""}`}
    >
      {/* a reader is told the one sentence, in the same words as before: what is drawn below is the same in pieces */}
      <span className="sr-only">{sentence}</span>
      <span ref={root} aria-hidden className="relative">
        {parts.map((part, index) => (
          <PartView
            key={part.key}
            part={part}
            index={index}
            shift={shift}
            appear={appear.includes(part.key)}
          />
        ))}
        {leaving.map((each) => (
          <LeavingPart key={each.name} {...each} leftsRef={lefts} done={done} />
        ))}
      </span>
    </p>
  );
}

/** What is drawn of the line: every part, or (`brief`) what was done alone. */
const drawnOf = (parts: ReadonlyArray<Part>, brief: boolean): ReadonlyArray<Part> =>
  brief ? parts.filter((part) => part.key === "done") : parts;

/**
 * "계획한 일 4개 중 3개 해냄 · 미룸 1 · 보너스 스티커 1": the parts that are 0 are left out, and with no plan "계획한 일 N개 중 M개 해냄" is too.
 * A day ahead says "계획한 일 4개": nothing is done on a day that has not come, and a 0 there reads as a judgement (C-7 of
 * the design review of 2026.12.02-7).
 * What a person's write changes rolls (D86): the number that changed rolls over 200ms, a part that comes (미룸, 보너스) comes
 * clear in 200ms and one that goes thins out in 150ms, and the rest of the line is carried over the same length. What the
 * person did not do (the first values, a read that came late, another device's, a write the server did not take and the
 * screen gives back, another day) is drawn at once, as is everything with reduced motion.
 * With something after it on its line (`brief`) only what was done is drawn, so that is never cut; a reader is still told
 * the whole sentence.
 */
export function DaySummaryLine({
  summary,
  ahead,
  brief = false,
}: {
  readonly summary: DaySummary;
  /** The day has not come. */
  readonly ahead: boolean;
  /** Something stands after it on its line. */
  readonly brief?: boolean;
}) {
  const reduce = useReducedMotion();
  const [seen, setSeen] = useState({
    summary,
    brief,
    /* a line that does not move is drawn again whole, so nothing of an earlier roll is left on it */
    epoch: 0,
    used: lastPersonMove(),
    shift: DURATIONS.base as number,
    appear: [] as ReadonlyArray<string>,
    leaving: [] as ReadonlyArray<Leaving>,
  });
  const done = useCallback(
    (name: string) =>
      setSeen((now) => ({ ...now, leaving: now.leaving.filter((each) => each.name !== name) })),
    [],
  );
  if (
    seen.brief !== brief ||
    seen.summary.total !== summary.total ||
    seen.summary.done !== summary.done ||
    seen.summary.postponed !== summary.postponed ||
    seen.summary.bonus !== summary.bonus
  ) {
    const took = takePersonMove(seen.used);
    const moves = took.moves && !reduce;
    const before = drawnOf(partsOf(seen.summary, ahead), seen.brief);
    const after = drawnOf(partsOf(summary, ahead), brief);
    setSeen({
      summary,
      brief,
      epoch: moves ? seen.epoch : seen.epoch + 1,
      used: took.used,
      shift: after.length < before.length ? DURATIONS.fast : DURATIONS.base,
      appear: moves
        ? after
            .filter((part) => !before.some((had) => had.key === part.key))
            .map((part) => part.key)
        : [],
      leaving: moves
        ? [
            ...seen.leaving,
            ...before
              .filter((had) => !after.some((part) => part.key === had.key))
              .map((had) => ({
                name: `${had.key}-${seen.epoch}-${took.used}`,
                part: had.key,
                text: sayPart(had),
              })),
          ]
        : [],
    });
  }
  const all = partsOf(summary, ahead);
  const sentence = all.map(sayPart).join(" · ");
  return (
    <Line
      key={seen.epoch}
      parts={drawnOf(all, brief)}
      shift={seen.shift}
      sentence={sentence}
      appear={seen.appear}
      leaving={seen.leaving}
      done={done}
    />
  );
}
