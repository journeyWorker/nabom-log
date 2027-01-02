import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "../lib/classes/index.ts";
import type { LineDraft } from "../outbox/index.ts";
import { IconPlus } from "./art/index.ts";
import { InlineField } from "./inline-field.tsx";
import { MotionRow, useReducedMotion } from "./motion/index.ts";

/** A title is 1 to 100 characters. */
const TITLE_MAX = 100;

/**
 * The line a list is written on, at its end, there whether or not the list has a line (D70): a green `+` and a field that
 * says what it writes (`label`, which is also what stands in it while it is empty). A title and Enter hand the title to
 * `onAdd` and the line is empty again with the focus where it was, for the next (three titles, three Enters, three lines).
 * An empty title and Enter do nothing and say nothing. `onAdd` resolves whether it was kept: when it was not, what was
 * typed is put back unless something else was typed since. `error` is what a refused title says, in the line, and goes
 * when something is typed (`onType`). The whole line is the field's `label`: a press on the `+` writes on it as a press
 * on the words does. The field has no ring or edge of its own: the line's one ink outline (the chosen mark), on the
 * line's corner (`rounded-control`, or the corner of the tile it is), is the only sign of the focus.
 *
 * It is a `li` for the list it ends, with the faces of that list in `className` (a tile of a group, a ruled row), and is
 * not a form: it may stand inside one (the to-dos of a plan), and Enter here writes the line, not the form. It keeps a
 * place above the tab bar and is brought into view after each line, so the soft keyboard never covers it. `rows` is how
 * many lines are above it: when it changes the focused field is scrolled to again, because the new line pushed it down.
 * It slides down to its new place only when the lines above it grew by the one written here (D40: the person did it);
 * lines a read brings (another device, a list the device kept from before) put it there at once, so it never passes
 * over a line already drawn (QA 2026.12.02-7 P3-1). What is left on the line is kept on the device (`draft`, the screen's
 * `useLineDraft` under the list's own name), so the page drawn again by itself (a new build, D82) or a closed app has it
 * back (QA 2026.12.03-9 P2-3); it is written at once as the field is left and as a line is written. The words read ahead
 * for it are on its first frame, and give way to the device's answer unless something was typed over them before it came
 * (another window may have written them as a line or wiped them off: code review 2026.12.04-4 arch-044-01). The line of
 * another list (another day opened in the same page) is another line: what was typed, its slide and an answer still to
 * come for a title written there stay with the list they were of (code review 2026.12.04-1 arch-041-01). `disabled` (no
 * connection, on a list whose lines go straight to the server): it keeps its place and takes nothing, so nothing under it
 * moves as the connection goes and comes (D40).
 */
export function AddLine(props: AddLineProps) {
  return <WritingLine key={props.draft.line} {...props} />;
}

interface AddLineProps {
  /** The name of the field for a reader, and what stands in it while it is empty. */
  readonly label: string;
  /** The line's words kept on the device under the list's own name (`useLineDraft("day:2026-12-03")`). */
  readonly draft: LineDraft;
  readonly rows: number;
  readonly onAdd: (title: string) => Promise<boolean> | boolean;
  readonly onType?: () => void;
  readonly error?: string | undefined;
  readonly maxLength?: number;
  readonly className?: string;
  readonly disabled?: boolean;
}

function WritingLine({
  label,
  draft,
  rows,
  onAdd,
  onType,
  error,
  maxLength = TITLE_MAX,
  className,
  disabled = false,
}: AddLineProps) {
  const [title, setTitle] = useState("");
  /* the words last put on the line, and whether they were the device's answer: after the answer nothing more is put */
  const [put, setPut] = useState<{ readonly words: string; readonly answered: boolean }>();
  if (draft.kept !== undefined && (put === undefined || (!put.answered && draft.answered))) {
    setPut({ words: draft.kept, answered: draft.answered });
    /* what was typed over the words put before is kept; the same words put again change nothing on the screen (D40) */
    if (title === (put?.words ?? "")) setTitle(draft.kept);
  }
  /* what is on the line now, for an answer that comes after it may have changed */
  const typed = useRef(title);
  useLayoutEffect(() => {
    typed.current = title;
  }, [title]);
  const line = useRef<HTMLLabelElement>(null);
  const reduce = useReducedMotion();
  /* the rows last drawn, whether a line was written here since, and how many times the line has slid for its own */
  const [drawn, setDrawn] = useState(rows);
  const [wrote, setWrote] = useState(false);
  const [slid, setSlid] = useState(0);
  if (rows !== drawn) {
    setDrawn(rows);
    if (wrote && rows === drawn + 1) setSlid(slid + 1);
    setWrote(false);
  }

  useEffect(() => {
    if (line.current?.contains(document.activeElement) === true)
      line.current.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [rows, reduce]);

  const add = (): void => {
    const trimmed = title.trim();
    if (trimmed === "") return;
    /* the field is empty at once, so the next title can be typed while the line is put on the device */
    setTitle("");
    draft.keep("");
    draft.flush();
    setWrote(true);
    void Promise.resolve(onAdd(trimmed)).then((added) => {
      if (added) return;
      /* nothing was added for it: a line a read brings next is not this one, and does not slide it */
      setWrote(false);
      if (typed.current !== "") return;
      setTitle(trimmed);
      draft.keep(trimmed);
    });
  };

  return (
    <MotionRow
      moves={slid}
      className={cn(
        "rounded-control focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-selected-outline",
        className,
      )}
    >
      <label
        ref={line}
        onBlur={() => draft.flush()}
        onKeyDown={(press) => {
          if (press.key !== "Enter" || press.nativeEvent.isComposing) return;
          press.preventDefault();
          add();
        }}
        className={cn(
          "flex min-h-row scroll-mb-tabbar items-center gap-1 pr-2",
          !disabled && "cursor-text",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "flex size-target shrink-0 items-center justify-center",
            disabled && "opacity-50",
          )}
        >
          <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground">
            <IconPlus size={20} />
          </span>
        </span>
        {/* the field is the whole rest of the row, 48px tall, and the `+` is its label too: a press anywhere on the line writes on it */}
        <InlineField
          label={label}
          placeholder={label}
          enterKeyHint="done"
          height="row"
          value={title}
          onValueChange={(next) => {
            setTitle(next);
            draft.keep(next);
            onType?.();
          }}
          maxLength={maxLength}
          disabled={disabled}
        />
      </label>
      {error !== undefined && (
        <p role="alert" className="px-4 pb-2 text-caption text-muted-foreground">
          {error}
        </p>
      )}
    </MotionRow>
  );
}
