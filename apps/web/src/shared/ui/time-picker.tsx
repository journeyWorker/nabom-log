import { cn } from "../lib/classes/index.ts";
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import { m } from "../i18n/index.ts";
import { MINUTE_STEP, partsOfTime, timeOfParts, type ClockTime } from "../lib/clock.ts";
import { nowMillis } from "../runtime/index.ts";
import { moveScroll, SHEET_NO_DRAG, useReducedMotion } from "./motion/index.ts";

/** The height of a line: the 44px of a target. */
const LINE = 44;
/** Lines seen in a column: the chosen one in the middle and two above and under it. */
const SEEN = 5;
/** ms the column has stood, as the frames find it, before the line in the middle is taken as the choice. */
const SETTLE = 120;
/** ms in which the digits typed on a column are one number (`1`, `2` is 12). */
const TYPED = 700;

const pad = (value: number): string => String(value).padStart(2, "0");

export interface TimeOption<Value extends string> {
  readonly value: Value;
  readonly label: string;
}

/**
 * One column of the picker: Avara's `time-picker` column (a `listbox` of `option`s), rolled by the finger. The lines
 * snap to the middle (`scroll-snap`), and the line that stands in the middle when the scroll stops is the choice. While
 * the column rolls, the line that passes the middle is drawn bold at each frame (read from the scroll), so the finger
 * sees what it is on; the choice is taken only when the roll stops, because a chosen line is rolled to the middle (and
 * the minute column drops a minute between two steps once another is chosen), which would pull the column under the
 * finger. That it has stopped is seen in the frames, never by a timer: on a page that is busy a timer comes due before
 * the page has heard how far the column has rolled, and would take a line it was only passing. A finger on the column has
 * not let it stop: nothing is chosen or moved until it is lifted. A chosen line is rolled to by the app's own move
 * (`moveScroll`): nothing on its way is chosen, and a finger put on the column or a wheel ends it. The keyboard and a
 * screen reader choose on it too (D80, D99): the column takes the focus once, the arrow keys
 * go to the line before and after, Home and End to the first and the last, the digits to the line of that number, and
 * the chosen line is the active one a reader reads (`aria-activedescendant`, the WAI-ARIA listbox). A press on a line
 * chooses it. A drag on a column rolls it and does not drag the sheet it is in. `autoFocus`: the column takes the focus
 * when it is drawn (the hour of the time sheet).
 */
export function TimeColumn<Value extends string>({
  label,
  options,
  value,
  onChange,
  autoFocus = false,
}: {
  readonly label: string;
  readonly options: ReadonlyArray<TimeOption<Value>>;
  readonly value: Value;
  readonly onChange: (value: Value) => void;
  readonly autoFocus?: boolean;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const drawn = useRef(false);
  /* the watch for the column to stand, after it has scrolled, and a move to the chosen line that is on its way */
  const watching = useRef(0);
  const moving = useRef<(() => void) | undefined>(undefined);
  /* a finger is on the column */
  const held = useRef(false);
  const typed = useRef({ text: "", at: 0 });
  const at = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  /* the line in the middle as the column last stood at a frame; none before it is first scrolled */
  const [middle, setMiddle] = useState<number | undefined>(undefined);
  const lineInMiddle = (element: HTMLElement): number =>
    Math.min(Math.max(Math.round(element.scrollTop / LINE), 0), options.length - 1);

  const choose = (index: number): void => {
    const option = options[Math.min(Math.max(index, 0), options.length - 1)];
    if (option !== undefined && option.value !== value) onChange(option.value);
  };
  /* a watch that was begun at one drawing chooses by what the column is given when it ends */
  const latest = useRef(choose);
  useLayoutEffect(() => {
    latest.current = choose;
  });

  const unwatch = (): void => {
    cancelAnimationFrame(watching.current);
    watching.current = 0;
  };
  const halt = (): void => moving.current?.();
  const watch = (): void => {
    let top = Number.NaN;
    let since = 0;
    let stood = 0;
    const look = (now: number): void => {
      const element = list.current;
      if (element === null) return;
      setMiddle(lineInMiddle(element));
      /* under a finger it has not stopped, however long it rests: it is counted from when the finger is gone */
      if (!held.current && element.scrollTop === top) stood += 1;
      else {
        top = element.scrollTop;
        since = now;
        stood = 0;
      }
      if (stood >= 2 && now - since >= SETTLE) {
        watching.current = 0;
        latest.current(lineInMiddle(element));
        return;
      }
      watching.current = requestAnimationFrame(look);
    };
    watching.current = requestAnimationFrame(look);
  };
  /* the person has the column: a move on its way ends where it is, and where the column comes to stand is watched */
  const take = (): void => {
    if (moving.current === undefined) return;
    halt();
    if (watching.current === 0) watch();
  };
  /* a second finger may be on another line of the column (`targetTouches` has only those of the line that was let go) */
  const lift = (event: TouchEvent): void => {
    const { currentTarget: column, touches } = event;
    held.current = Array.from(touches).some(
      ({ target }) => target instanceof Node && column.contains(target),
    );
  };

  /* the chosen line stands in the middle: at once when it is first drawn, rolled there when it is chosen by a key or a press (a first line that is already in the middle, index 0, is drawn too) */
  const bringToMiddle = useEffectEvent((line: number): void => {
    const element = list.current;
    if (element === null) return;
    halt();
    const to = line * LINE;
    if (Math.abs(element.scrollTop - to) >= 1) {
      if (!drawn.current) element.scrollTop = to;
      else {
        unwatch();
        /* a column that snaps takes every write to a line: it does not snap while it is moved */
        element.style.scrollSnapType = "none";
        const end = (): void => {
          moving.current = undefined;
          element.style.scrollSnapType = "";
        };
        const stop = moveScroll(element, to, !reduce, { stood: end, gaveUp: end });
        moving.current = () => {
          stop();
          end();
        };
      }
    }
    drawn.current = true;
  });
  useLayoutEffect(() => bringToMiddle(at), [at]);
  useEffect(() => {
    if (autoFocus) list.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  useEffect(
    () => () => {
      halt();
      unwatch();
    },
    // as the column goes; both read the refs alone
    [],
  );

  const key = (event: KeyboardEvent<HTMLDivElement>): void => {
    const moves: Partial<Record<string, number>> = {
      ArrowUp: at - 1,
      ArrowDown: at + 1,
      Home: 0,
      End: options.length - 1,
    };
    const move = moves[event.key];
    if (move !== undefined) {
      event.preventDefault();
      choose(move);
      return;
    }
    if (!/^\d$/.test(event.key)) return;
    event.preventDefault();
    const now = nowMillis();
    const text = now - typed.current.at < TYPED ? `${typed.current.text}${event.key}` : event.key;
    typed.current = { text, at: now };
    const found = options.findIndex((option) => Number(option.label) === Number(text));
    if (found >= 0) choose(found);
  };

  return (
    <div
      ref={list}
      role="listbox"
      tabIndex={0}
      aria-label={label}
      aria-activedescendant={`${id}-${at}`}
      {...{ [SHEET_NO_DRAG]: "" }}
      onKeyDown={key}
      onWheel={take}
      onTouchStart={() => {
        held.current = true;
        take();
      }}
      onTouchEnd={lift}
      onTouchCancel={lift}
      onScroll={() => {
        const element = list.current;
        if (element === null) return;
        if (moving.current !== undefined) setMiddle(lineInMiddle(element));
        else if (watching.current === 0) watch();
      }}
      style={{ height: SEEN * LINE, paddingBlock: ((SEEN - 1) / 2) * LINE }}
      className="relative w-20 snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-control outline-none select-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-scrollbar]:hidden"
    >
      {options.map((option, index) => (
        <div
          key={option.value}
          id={`${id}-${index}`}
          role="option"
          aria-selected={index === at}
          onClick={() => choose(index)}
          className={cn(
            "tabular flex h-target cursor-pointer snap-center items-center justify-center text-body transition-colors duration-instant motion-reduce:transition-none",
            index === (middle ?? at) ? "font-bold text-foreground" : "text-muted-foreground",
          )}
        >
          {option.label}
        </div>
      ))}
    </div>
  );
}

/**
 * The frame of the columns: a group side by side, with the line in the middle across them all drawn as the app's mark of
 * a choice (`selected-mark`, D60). The start of the day chooses its hour on one column in it.
 */
export function TimeColumns({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="relative flex justify-center gap-2">
      <span
        aria-hidden
        style={{ top: ((SEEN - 1) / 2) * LINE, height: LINE }}
        className="selected-mark pointer-events-none absolute inset-x-0 rounded-control"
      />
      {children}
    </div>
  );
}

const MERIDIEMS = [
  { value: "am", label: m.time_am() },
  { value: "pm", label: m.time_pm() },
] as const;
const HOURS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));

/** The steps of the minute column, with the minute the time already has when it is between two (a time written elsewhere). */
const minutesOf = (minute: number): ReadonlyArray<TimeOption<string>> => {
  const steps = Array.from({ length: 60 / MINUTE_STEP }, (_, index) => index * MINUTE_STEP);
  return [...new Set([...steps, minute])]
    .toSorted((a, b) => a - b)
    .map((each) => ({ value: String(each), label: pad(each) }));
};

/**
 * A time of day as three columns side by side: 오전·오후, the hour 1 to 12 and the minute (in steps of five). It is
 * Avara's `time-picker` in the product's tokens: the line in the middle, across the three, is the app's mark of a
 * choice (`selected-mark`, D60). The time sheet and the start of the day choose a time with it. `autoFocus`: the hour
 * column takes the focus when it is drawn.
 */
export function TimePicker({
  value,
  onChange,
  autoFocus = false,
}: {
  readonly value: ClockTime;
  readonly onChange: (time: ClockTime) => void;
  readonly autoFocus?: boolean;
}) {
  const { pm, hour, minute } = partsOfTime(value);
  const set = (next: Partial<{ pm: boolean; hour: number; minute: number }>): void =>
    onChange(timeOfParts({ pm, hour, minute, ...next }));
  return (
    <TimeColumns label={m.time_picker_label()}>
      <TimeColumn
        label={m.time_meridiem()}
        options={MERIDIEMS}
        value={pm ? "pm" : "am"}
        onChange={(next) => set({ pm: next === "pm" })}
      />
      <TimeColumn
        label={m.time_hour()}
        options={HOURS}
        value={String(hour)}
        autoFocus={autoFocus}
        onChange={(next) => set({ hour: Number(next) })}
      />
      <TimeColumn
        label={m.time_minute()}
        options={minutesOf(minute)}
        value={String(minute)}
        onChange={(next) => set({ minute: Number(next) })}
      />
    </TimeColumns>
  );
}
