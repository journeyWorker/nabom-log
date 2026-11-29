import { useEffect, useRef, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { InlineField } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import { TILE } from "./tile-group.tsx";

/** A title is 1 to 100 characters. */
const TITLE_MAX = 100;

/**
 * The last line of 언젠가, the one a to-do is written on: a title and Enter keep it (no day is asked), the line is
 * empty again with the focus where it was and the kept one stands above it, for the next (three titles, three Enters,
 * three lines). An empty title and Enter do nothing and say nothing. It keeps a place above the tab bar and is brought
 * into view after each line, so the soft keyboard never covers it. `rows` is how many lines are above it: when it
 * changes the focused field is scrolled to again, because the new line pushed it down.
 */
export function SomedayAddLine({ rows }: { readonly rows: number }) {
  const { addToSomeday } = useScheduleActions();
  const [title, setTitle] = useState("");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (form.current?.contains(document.activeElement) === true)
      form.current.scrollIntoView({ block: "nearest" });
  }, [rows]);

  const add = (): void => {
    const trimmed = title.trim();
    if (trimmed === "") return;
    /* the field is empty at once, so the next title can be typed while the line is put on the device */
    setTitle("");
    void addToSomeday({ title: trimmed, category: "todo" }).then((kept) => {
      // a write the device could not keep says so; what was typed is put back unless something else was typed since
      if (!kept) setTitle((now) => (now === "" ? trimmed : now));
    });
  };

  return (
    <MotionRow
      className={`${TILE} bg-tile focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-selected-outline`}
    >
      <form
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
        className="flex min-h-row scroll-mb-tabbar items-center gap-1 pr-2"
      >
        <span aria-hidden className="flex size-target shrink-0 items-center justify-center">
          <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground">
            <IconPlus size={20} />
          </span>
        </span>
        {/* the tile's one ink line is the only mark of the focus: the field draws no ring or edge of its own */}
        <label className="flex min-h-row min-w-0 flex-1 items-center">
          <InlineField
            label={m.someday_add()}
            placeholder={m.someday_add()}
            enterKeyHint="done"
            value={title}
            onValueChange={setTitle}
            maxLength={TITLE_MAX}
          />
        </label>
      </form>
    </MotionRow>
  );
}
