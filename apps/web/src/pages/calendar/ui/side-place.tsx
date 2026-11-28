import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useScheduleActions, type UnplacedGroup } from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Button, Pressable, RoundCheck, SectionTitle, TextField } from "~/shared/ui/index.ts";
import { landingAt, type Landing, type Point } from "../model/axis-point.ts";
import { TITLE_MAX } from "../model/schedule-fields.ts";
import type { Span } from "../model/time-steps.ts";
import { useRowDrag } from "../model/use-row-drag.ts";

/**
 * What is beside the day from 600px when no plan is open there: the to-dos not put on a day yet, the ones of an event under
 * the event's name and the rest under `언젠가`, and at the end the line to write the next. A row is put on the day's axis,
 * which is the column at its left: it is carried there by its handle (or held 300ms, or moved by a mouse) and dropped on a
 * free place, which shows the hour it would stand in; or it is pressed (`날짜에 놓기`: the row is in hand and outlined) and a free place of the axis
 * is pressed. Dropped over the band above the axis it is on the day with no time. Dropped anywhere else it goes back and
 * nothing changes. The check of a row is its own (it is done today, in no day's plan).
 */
export function SidePlace({
  groups,
  loose,
  failed,
  heldId,
  onRetry,
  onHold,
  onGhost,
  onDrop,
}: {
  readonly groups: ReadonlyArray<UnplacedGroup> | undefined;
  readonly loose: ReadonlyArray<PlanItem> | undefined;
  readonly failed: boolean;
  /** The row in hand, to be put by a press on the axis. */
  readonly heldId: string | undefined;
  readonly onRetry: () => void;
  /** A row is pressed: it is the one in hand (`[]` lets it go). */
  readonly onHold: (items: ReadonlyArray<PlanItem>) => void;
  /** Where the carried row would land on the axis, for its outline; `undefined` when it is not over a free place. */
  readonly onGhost: (span: Span | undefined) => void;
  readonly onDrop: (item: PlanItem, landing: Landing) => void;
}) {
  const actions = useScheduleActions();
  const [title, setTitle] = useState("");
  const [floating, setFloating] = useState<{ item: PlanItem; point: Point } | undefined>(undefined);
  const ghost = useRef<Span | undefined>(undefined);

  const drag = useRowDrag<PlanItem>({
    onFloat: (next) => {
      setFloating(next);
      const landing = next === undefined ? undefined : landingAt(next.point);
      const span = landing?.kind === "time" ? landing.span : undefined;
      if (span?.start === ghost.current?.start && span?.end === ghost.current?.end) return;
      ghost.current = span;
      onGhost(span);
    },
    onDrop: (item, point) => {
      const landing = landingAt(point);
      if (landing !== undefined) onDrop(item, landing);
    },
  });

  const add = (): void => {
    const trimmed = title.trim();
    if (trimmed === "") return;
    setTitle("");
    void actions.addToSomeday({ title: trimmed, category: "todo" }).then((kept) => {
      if (!kept) setTitle((now) => (now === "" ? trimmed : now));
    });
  };

  const row = (item: PlanItem) => {
    const held = heldId === item.id;
    return (
      <li
        key={item.id}
        data-slot="side-row"
        data-held={held ? "" : undefined}
        className={cx(
          "flex min-h-row items-center rounded-surface",
          held && "ring-2 ring-selected-outline",
          floating?.item.id === item.id && "opacity-40",
        )}
      >
        <Pressable
          aria-label={m.plan_side_grip({ title: item.title })}
          {...drag.grip(item)}
          className="flex size-target shrink-0 cursor-grab touch-none items-center justify-center rounded-control text-muted-foreground"
        >
          <span aria-hidden className="grid grid-cols-2 gap-0.5">
            {Array.from({ length: 6 }, (_, at) => (
              <span key={at} className="size-1 rounded-full bg-current" />
            ))}
          </span>
        </Pressable>
        <Pressable
          aria-label={m.plan_todo_open({ title: item.title })}
          onClick={() => void actions.checkSomeday(item)}
          className="flex size-target shrink-0 items-center justify-center rounded-full"
        >
          <RoundCheck checked={false} tabIndex={-1} aria-hidden className="pointer-events-none" />
        </Pressable>
        <Pressable
          aria-label={(held ? m.plan_side_held : m.plan_side_row)({ title: item.title })}
          aria-pressed={held}
          {...drag.body(item)}
          onClick={() => onHold(held ? [] : [item])}
          className="min-w-0 flex-1 rounded-control py-2 pr-2 text-left text-body break-words"
        >
          {item.title}
        </Pressable>
      </li>
    );
  };

  const empty = (groups?.length ?? 0) === 0 && (loose?.length ?? 0) === 0;
  return (
    <section
      aria-label={m.plan_side_title()}
      data-slot="side-place"
      className="flex flex-col gap-2 pb-6 pt-2"
    >
      <SectionTitle className="px-page">{m.plan_side_title()}</SectionTitle>
      {failed && (
        <div className="flex flex-col items-start gap-1 px-page">
          <p className="text-label text-muted-foreground">{m.plan_side_unread()}</p>
          <Button variant="outline" size="touch" onClick={onRetry}>
            {m.day_reload()}
          </Button>
        </div>
      )}
      <div className="flex flex-col px-page">
        {groups?.map((group) => (
          <div key={group.key} className="flex flex-col">
            <h3 className="pt-2 text-label font-bold text-muted-foreground">{group.title}</h3>
            <ul>{group.items.map(row)}</ul>
          </div>
        ))}
        {loose !== undefined && loose.length > 0 && (
          <div className="flex flex-col">
            {(groups?.length ?? 0) > 0 && (
              <h3 className="pt-2 text-label font-bold text-muted-foreground">
                {m.plan_side_someday()}
              </h3>
            )}
            <ul>{loose.map(row)}</ul>
          </div>
        )}
        {empty && !failed && groups !== undefined && (
          <p className="py-2 text-label text-muted-foreground">{m.plan_side_empty()}</p>
        )}
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
          className="flex min-h-row items-center gap-1"
        >
          <span aria-hidden className="flex size-target shrink-0 items-center justify-center">
            <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground">
              <IconPlus size={20} />
            </span>
          </span>
          <TextField
            label={m.plan_side_add()}
            hideLabel
            placeholder={m.plan_side_add()}
            enterKeyHint="done"
            value={title}
            onValueChange={setTitle}
            maxLength={TITLE_MAX}
            className="min-w-40 flex-1"
          />
        </form>
      </div>
      {floating !== undefined &&
        createPortal(
          <div
            aria-hidden
            data-slot="carried-row"
            style={{ left: floating.point.x, top: floating.point.y }}
            className="pointer-events-none fixed z-50 max-w-64 -translate-x-1/2 -translate-y-1/2 truncate rounded-surface bg-card px-4 py-3 text-body font-bold shadow-overlay ring-1 ring-border"
          >
            {floating.item.title}
          </div>,
          document.body,
        )}
    </section>
  );
}
