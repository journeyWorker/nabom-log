import { useEffect, useRef, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { TextField } from "~/shared/ui/index.ts";
import { TITLE_MAX } from "../model/schedule-fields.ts";

/**
 * `일정 추가` at the end of the band of what has no time: a title and Enter make an all-day plan on that day, and the field
 * is empty again with the focus where it was, for the next one (three titles, three Enters, three lines). An empty title
 * and Enter do nothing, and say nothing. There is no `자세히`: what a plan has besides its title (a repeat, a note) is put in
 * on its own page, once it is made (D47).
 *
 * The field is 10rem wide at least: where the row has not that room (a window of 200px, the text of the device twice as
 * large) it goes under the mark, whole, and is not a sliver beside it.
 *
 * The field keeps a place above the tab bar (`scroll-mb`) and is brought into view after each line, so the soft keyboard
 * never covers it. `rows` is how many lines the day has: when it changes, the focused field is scrolled to again, because
 * the new line pushed it down.
 */
export function DayAddLine({
  date,
  rows,
  onAdded,
}: {
  readonly date: LocalDate;
  readonly rows: number;
  /** A line was written: the band opens out what it had folded, so the new line is seen where it was put (at the end). */
  readonly onAdded: () => void;
}) {
  const actions = useScheduleActions();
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
    onAdded();
    void actions.add({ title: trimmed, category: "todo", on: date }).then((kept) => {
      // a write the device could not keep says so; what was typed is put back unless something else was typed since
      if (!kept) setTitle((now) => (now === "" ? trimmed : now));
    });
  };

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
      className="flex min-h-row scroll-mb-tabbar flex-wrap items-center gap-x-1"
    >
      <span aria-hidden className="flex size-target shrink-0 items-center justify-center">
        <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground">
          <IconPlus size={20} />
        </span>
      </span>
      <TextField
        label={m.day_add()}
        hideLabel
        placeholder={m.day_add()}
        enterKeyHint="done"
        value={title}
        onValueChange={setTitle}
        maxLength={TITLE_MAX}
        className="min-w-40 flex-1 basis-40"
      />
    </form>
  );
}
