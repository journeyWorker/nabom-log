import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  DURATIONS,
  EASES,
  lastPersonMove,
  Roll,
  takePersonMove,
} from "~/shared/ui/motion/index.ts";

/** What stands in a message where a number goes, so the words around the numbers are known whatever order a language puts them in. */
const SLOTS = ["\uE000", "\uE001"] as const;

interface Part {
  readonly key: "done" | "postponed" | "bonus";
  /** The message with {@link SLOTS} where its numbers are. */
  readonly text: string;
  readonly numbers: ReadonlyArray<number>;
}

const partsOf = (summary: DaySummary): ReadonlyArray<Part> => [
  ...(summary.total > 0
    ? [
        {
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

/** A piece of the line that is carried to its new place over `shift` when what is before it changes its length. */
function Piece({ shift, children }: { readonly shift: number; readonly children: ReactNode }) {
  return (
    <motion.span
      layout="position"
      transition={{ layout: { duration: shift, ease: EASES.enter } }}
      className="inline-block whitespace-pre"
    >
      {children}
    </motion.span>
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

/**
 * The line as it is drawn: each number is a `Roll`, each part is a span that comes clear in 200ms and goes in 150ms
 * (the ones after it are carried over the same length as it comes or goes), and the words after a number that grew a
 * digit are carried over 200ms. It is drawn once per `key` of its owner, so a change that does not move is a new line.
 */
function Line({
  summary,
  shift,
  sentence,
}: {
  readonly summary: DaySummary;
  readonly shift: number;
  readonly sentence: string;
}) {
  return (
    <p className="tabular truncate text-label text-muted-foreground">
      {/* a reader is told the one sentence, in the same words as before: what is drawn below is the same in pieces */}
      <span className="sr-only">{sentence}</span>
      <span aria-hidden className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          {partsOf(summary).map((part, index) => (
            <motion.span
              key={part.key}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: DURATIONS.base, ease: EASES.enter } }}
              exit={{ opacity: 0, transition: { duration: DURATIONS.fast, ease: EASES.exit } }}
              className="inline-block whitespace-pre"
            >
              {index > 0 && <Piece shift={shift}>{" · "}</Piece>}
              <PartText part={part} shift={shift} />
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    </p>
  );
}

/**
 * "계획한 일 4개 중 3개 해냄 · 미룸 1 · 보너스 스티커 1": the parts that are 0 are left out, and with no plan "계획한 일 N개 중 M개 해냄" is too.
 * What a person's write changes rolls (D86): the number that changed rolls over 200ms, a part that comes (미룸, 보너스) comes
 * clear in 200ms and one that goes thins out in 150ms, and the rest of the line is carried over the same length. What the
 * person did not do (the first values, a read that came late, another device's, a write the server did not take and the
 * screen gives back, another day) is drawn at once, as is everything with reduced motion.
 */
export function DaySummaryLine({ summary }: { readonly summary: DaySummary }) {
  const reduce = useReducedMotion() === true;
  const [seen, setSeen] = useState({
    summary,
    /* a line that does not move is drawn again whole, so nothing of an earlier roll is left on it */
    epoch: 0,
    used: lastPersonMove(),
    shift: DURATIONS.base as number,
  });
  if (
    seen.summary.total !== summary.total ||
    seen.summary.done !== summary.done ||
    seen.summary.postponed !== summary.postponed ||
    seen.summary.bonus !== summary.bonus
  ) {
    const took = takePersonMove(seen.used);
    const moves = took.moves && !reduce;
    setSeen({
      summary,
      epoch: moves ? seen.epoch : seen.epoch + 1,
      used: took.used,
      shift:
        partsOf(summary).length < partsOf(seen.summary).length ? DURATIONS.fast : DURATIONS.base,
    });
  }
  const sentence = partsOf(summary)
    .map((part) =>
      part.text.replace(new RegExp(`[${SLOTS.join("")}]`, "g"), (slot) =>
        String(part.numbers[SLOTS.indexOf(slot as (typeof SLOTS)[number])]),
      ),
    )
    .join(" · ");
  return <Line key={seen.epoch} summary={summary} shift={seen.shift} sentence={sentence} />;
}
