import { useNavigate } from "@tanstack/react-router";
import { MAX_CHILDREN, type ItemParent } from "@nabom/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  datedEntries,
  placeAddress,
  placedAt,
  useChildren,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import {
  Button,
  InlineField,
  Pressable,
  RoundCheck,
  SectionTitle,
  showToast,
} from "~/shared/ui/index.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { TITLE_MAX } from "../model/schedule-fields.ts";

/** The parent a to-do of this row hangs on: the plan's chain (its first plan), or the day of a repeat. */
export const parentOf = (entry: Entry): ItemParent =>
  entry.ref.kind === "occurrence"
    ? { kind: "occurrence", seriesId: entry.ref.seriesId, originalDate: entry.ref.date }
    : { kind: "item", id: entry.childKey };

/** A to-do as the row of a day draws it, for the check that is a plan's own (it is on a day). */
const rowOf = (item: PlanItem): Entry | undefined =>
  datedEntries({ items: [item], occurrences: [], series: [] })[0];

const whenOf = (item: PlanItem): string | undefined =>
  item.placement.kind === "date"
    ? placedAt(item.placement.on, item.when?.kind === "timed" ? item.when.start : undefined)
    : undefined;

/**
 * The to-dos that hang on a plan or an event (`할 일`, `준비할 일` for an event): the head with how many are done, a line for
 * each (a circle, the title and, once it is put on a day, where; or `날짜에 놓기` while it has none), and at the end the line
 * to write the next. They are written with no day. Their checks are their own: the plan's circle and these never change each
 * other. An event whose to-dos are not all put has `남은 N개 하나씩 놓기`.
 *
 * To put one: from 600px the plan's page and the day's axis are on the screen together, so the line is held (`onHold`) and
 * a press on a free place of the axis puts it there; on a narrow window the small sheet of the day and the time opens.
 */
export function TodosSection({
  entry,
  heldId,
  onHold,
}: {
  readonly entry: Entry;
  /** The to-do that is held now, to be put on the axis. */
  readonly heldId?: string | undefined;
  /** Beside the day's axis: holds the to-dos to be put on it. Without it the place screen opens. */
  readonly onHold?: ((items: ReadonlyArray<PlanItem>) => void) | undefined;
}) {
  const actions = useScheduleActions();
  const kids = useChildren(entry.childKey);
  const { columns } = useWindowClass();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const event = entry.category === "anniversary";
  const items = kids.items ?? [];
  const done = items.filter((item) => item.outcome === "done").length;
  const unplaced = useMemo(
    () => items.filter((item) => item.placement.kind === "someday" && item.outcome === "open"),
    [items],
  );
  const full = items.length >= MAX_CHILDREN;

  /* an event whose to-dos are all checked says so once, as it happens (not when the page opens on it) */
  const all = event && items.length > 0 && done === items.length;
  const wasAll = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (kids.items === undefined) return;
    if (wasAll.current === false && all)
      showToast({ message: m.plan_todos_all_done({ title: entry.title }) });
    wasAll.current = all;
  }, [all, kids.items, entry.title]);

  /* the day's axis is beside the plan's page (the day tab, from 600px): the line is held and a free place of the axis is pressed. Anywhere else the place screen is opened holding them */
  const place = (list: ReadonlyArray<PlanItem>): void => {
    if (columns >= 2 && onHold !== undefined) onHold(list);
    else
      void navigate(
        placeAddress(
          list.map((item) => item.id),
          { parent: entry.childKey },
        ),
      );
  };
  const toggle = (item: PlanItem): void => {
    const row = rowOf(item);
    if (row !== undefined) void actions.toggle(row);
    else if (item.outcome === "open") void actions.checkSomeday(item);
  };
  const add = (): void => {
    const trimmed = title.trim();
    if (trimmed === "" || full) return;
    setTitle("");
    void actions
      .addToSomeday({ title: trimmed, category: "todo", parent: parentOf(entry) })
      .then((kept) => {
        if (!kept) setTitle((now) => (now === "" ? trimmed : now));
      });
  };

  const head = event ? m.plan_todos_event() : m.plan_todos_plan();
  const action = event ? m.plan_todo_place() : m.plan_todo_place_apart();
  return (
    <section aria-label={head} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <SectionTitle>{head}</SectionTitle>
        {items.length > 0 && (
          <span className="tabular text-label text-muted-foreground">
            {m.plan_todos_count({ done, total: items.length })}
          </span>
        )}
      </div>
      <ul className="flex flex-col gap-seam">
        {items.map((item) => {
          const at = whenOf(item);
          const checked = item.outcome === "done";
          return (
            <li
              key={item.id}
              data-held={heldId === item.id ? "" : undefined}
              className={cx(
                "flex min-h-row items-center gap-1 overflow-hidden rounded-chip first:rounded-t-group last:rounded-b-group",
                heldId === item.id ? "selected-mark" : "bg-tile",
              )}
            >
              <Pressable
                aria-label={(checked ? m.plan_todo_done : m.plan_todo_open)({ title: item.title })}
                onClick={() => toggle(item)}
                className="flex size-target shrink-0 items-center justify-center rounded-full"
              >
                <RoundCheck
                  checked={checked}
                  tabIndex={-1}
                  aria-hidden
                  className="pointer-events-none"
                />
              </Pressable>
              <div className="flex min-w-0 flex-1 flex-col py-1">
                <span className={cx("break-words text-body", checked && "text-muted-foreground")}>
                  {item.title}
                </span>
                {at !== undefined && (
                  <Pressable
                    aria-label={m.plan_todo_place_aria({ title: item.title, action })}
                    onClick={() => place([item])}
                    className="tabular w-fit rounded-control text-left text-caption text-muted-foreground underline underline-offset-4"
                  >
                    {at}
                  </Pressable>
                )}
              </div>
              {at === undefined && !checked && (
                <Button
                  variant="ghost"
                  size="touch"
                  aria-label={m.plan_todo_place_aria({ title: item.title, action })}
                  onClick={() => place([item])}
                >
                  {action}
                </Button>
              )}
            </li>
          );
        })}
        <li className="overflow-hidden rounded-chip bg-tile first:rounded-t-group last:rounded-b-group">
          {/* not a form: this section stands inside the plan's own form, and Enter here writes the line, not the plan */}
          <div
            onKeyDown={(press) => {
              if (press.key !== "Enter") return;
              press.preventDefault();
              add();
            }}
            className="flex min-h-row items-center gap-1 pr-3 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-selected-outline"
          >
            <span aria-hidden className="flex size-target shrink-0 items-center justify-center">
              <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground">
                <IconPlus size={20} />
              </span>
            </span>
            <label className="flex min-h-row min-w-0 flex-1 items-center">
              <InlineField
                label={event ? m.plan_todos_add_event() : m.plan_todos_add_plan()}
                placeholder={event ? m.plan_todos_add_event() : m.plan_todos_add_plan()}
                enterKeyHint="done"
                value={title}
                onValueChange={setTitle}
                maxLength={TITLE_MAX}
              />
            </label>
          </div>
        </li>
      </ul>
      {full && <p className="text-caption text-muted-foreground">{m.plan_todos_full()}</p>}
      {event && unplaced.length > 0 && (
        <Button variant="outline" size="touch" className="mt-2" onClick={() => place(unplaced)}>
          {m.plan_todos_place_all({ count: unplaced.length })}
        </Button>
      )}
    </section>
  );
}
