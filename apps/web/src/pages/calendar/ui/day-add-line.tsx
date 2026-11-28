import { useEffect, useRef, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { handOverDraft } from "~/shared/outbox/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Button, TextField } from "~/shared/ui/index.ts";
import { newFields, ScheduleFields, TITLE_MAX } from "../model/schedule-fields.ts";

/**
 * `일정 추가` at the foot of the day's list: a title and Enter make an all-day plan on that day, and the field is empty
 * again with the focus where it was, for the next one (three titles, three Enters, three lines). An empty title and Enter
 * do nothing, and say nothing. `자세히` opens the page of a plan with the title that was being typed.
 *
 * The field is 10rem wide at least: where the row has not that room (a window of 200px, the text of the device twice as large)
 * the field goes under the mark and the button, whole, and is not a sliver beside them.
 *
 * The page of the day scrolls, not a sheet: the field keeps a place above the tab bar (`scroll-mb`) and is brought into view
 * after each line, so the soft keyboard never covers it. `rows` is how many lines the day has: when it changes, the
 * focused field is scrolled to again, because the new line pushed it down.
 */
export function DayAddLine({
  date,
  rows,
  onMore,
}: {
  readonly date: LocalDate;
  readonly rows: number;
  readonly onMore: () => void;
}) {
  const actions = useScheduleActions();
  const owner = useViewer().data?.id;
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
    void actions.add({ title: trimmed, category: "todo", on: date }).then((kept) => {
      // a write the device could not keep says so; what was typed is put back unless something else was typed since
      if (!kept) setTitle((now) => (now === "" ? trimmed : now));
    });
  };

  const more = async (): Promise<void> => {
    const trimmed = title.trim();
    if (owner !== undefined && trimmed !== "")
      await handOverDraft({
        owner,
        page: `schedule-new:${date}`,
        schema: ScheduleFields,
        value: { ...newFields(date), title: trimmed },
      });
    setTitle("");
    onMore();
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
      <Button type="button" variant="ghost" size="touch" onClick={() => void more()}>
        {m.day_details()}
      </Button>
    </form>
  );
}
