import { childrenList, reorderPart, SOMEDAY_LIST } from "@nabom/domain";
import { useRef, useState } from "react";
import {
  CarriedRow,
  KindCircle,
  landingAt,
  useCarryOut,
  useChildren,
  useListOrder,
  useScheduleActions,
  type Landing,
  type Point,
  type Span,
  type UnplacedGroup,
} from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import {
  AddLine,
  Button,
  Pressable,
  ReorderList,
  SectionTitle,
  type Outside,
} from "~/shared/ui/index.ts";

/** What the rows of the column need from it: which row is in hand, and what a press of a row and of its circle does. */
interface Rows {
  readonly heldId: string | undefined;
  readonly outside: Outside<PlanItem>;
  readonly onHold: (items: ReadonlyArray<PlanItem>) => void;
}

/** A part of an ordered list the column shows (the to-dos not put on a day yet): it is ordered within the whole list. */
function PartList({
  list,
  rows,
  whole,
  ctx,
}: {
  readonly list: string;
  readonly rows: ReadonlyArray<PlanItem>;
  /** Every row of the list, done and put ones too, as the list has them. */
  readonly whole: ReadonlyArray<PlanItem> | undefined;
  readonly ctx: Rows;
}) {
  const order = useListOrder(list);
  const actions = useScheduleActions();
  const keyOf = (item: PlanItem): string => item.id;
  return (
    <ReorderList
      items={order.arrange(rows, keyOf)}
      keyOf={keyOf}
      nameOf={(item) => item.title}
      outside={ctx.outside}
      slot="side-rows"
      onReorder={(ids) =>
        order.reorder(reorderPart(order.arrange(whole ?? rows, keyOf).map(keyOf), ids))
      }
      rowClassName={(item) =>
        cx("min-h-row rounded-surface", ctx.heldId === item.id && "selected-mark")
      }
    >
      {(item) => {
        const held = ctx.heldId === item.id;
        return (
          <>
            <Pressable
              aria-label={m.plan_todo_open({ title: item.title })}
              onClick={() => void actions.checkSomeday(item)}
              className="flex size-target shrink-0 items-center justify-center rounded-full"
            >
              <KindCircle category={item.category} />
            </Pressable>
            <Pressable
              aria-label={(held ? m.plan_side_held : m.plan_side_row)({ title: item.title })}
              aria-pressed={held}
              data-slot="side-row"
              onClick={() => ctx.onHold(held ? [] : [item])}
              className="min-w-0 flex-1 rounded-control py-2 pr-2 text-left text-body break-words"
            >
              {item.title}
            </Pressable>
          </>
        );
      }}
    </ReorderList>
  );
}

/** The to-dos of an event not put on a day yet, under its name: a part of the event's own list of to-dos. */
function EventGroup({ group, ctx }: { readonly group: UnplacedGroup; readonly ctx: Rows }) {
  const all = useChildren(group.key);
  return (
    <div className="flex flex-col">
      <h3 className="pt-2 text-label font-bold text-muted-foreground">{group.title}</h3>
      <PartList list={childrenList(group.key)} rows={group.items} whole={all.items} ctx={ctx} />
    </div>
  );
}

/**
 * What is beside the day from 600px when no plan is open there: the to-dos not put on a day yet, under `언젠가` as the
 * to-do tab names them, with the line to write the next at the end of them, and then the ones of an event under the
 * event's name. Each is in its list's order (D100), a part of it: the someday list's, or the event's to-dos'. One handle
 * does both (F6): carried in the column, a row takes another place in its list; carried out of it over the day, the rows
 * go back to their places and the hour it would stand in is outlined, and let go there it is put on the day at that time
 * (over the band above the axis, or over the day shown as its list: on the day with no time; over a day of the week strip: on
 * that day with no time, its outline the dashed line of the days of the small month). Let go anywhere else it goes
 * back and nothing changes. Or a row is pressed (`날짜에 놓기`: the row is in hand and outlined) and a free place of the axis
 * is pressed. The check of a row is its own (it is done today, in no day's plan).
 */
export function SidePlace({
  groups,
  loose,
  someday,
  failed,
  heldId,
  onRetry,
  onHold,
  onGhost,
  onUntimed,
  onOverDay,
  onDrop,
}: {
  readonly groups: ReadonlyArray<UnplacedGroup> | undefined;
  readonly loose: ReadonlyArray<PlanItem> | undefined;
  /** The whole someday list, done ones too: what `loose` is ordered within. */
  readonly someday: ReadonlyArray<PlanItem> | undefined;
  readonly failed: boolean;
  /** The row in hand, to be put by a press on the axis. */
  readonly heldId: string | undefined;
  readonly onRetry: () => void;
  /** A row is pressed: it is the one in hand (`[]` lets it go). */
  readonly onHold: (items: ReadonlyArray<PlanItem>) => void;
  /** Where the carried row would land on the axis, for its outline; `undefined` when it is not over a free place. */
  readonly onGhost: (span: Span | undefined) => void;
  /** The carried row is over the day with no time (the day as its list, or the band over the axis): its place at the end is outlined. */
  readonly onUntimed: (over: boolean) => void;
  /** The carried row is over a day of the week strip: that day is outlined, and the row is put on it with no time. */
  readonly onOverDay: (day: string | undefined) => void;
  readonly onDrop: (item: PlanItem, landing: Landing) => void;
}) {
  const actions = useScheduleActions();
  const [floating, setFloating] = useState<{ item: PlanItem; point: Point } | undefined>(undefined);
  const ghost = useRef<Span | undefined>(undefined);

  const outside = useCarryOut<PlanItem>({
    onFloat: (next) => {
      setFloating(next);
      const landing = next === undefined ? undefined : landingAt(next.point);
      const span = landing?.kind === "time" ? landing.span : undefined;
      onUntimed(landing?.kind === "untimed");
      onOverDay(landing?.kind === "day" ? landing.day : undefined);
      if (span?.start === ghost.current?.start && span?.end === ghost.current?.end) return;
      ghost.current = span;
      onGhost(span);
    },
    onDrop: (item, point) => {
      const landing = landingAt(point);
      if (landing !== undefined) onDrop(item, landing);
    },
  });
  const ctx: Rows = { heldId, outside, onHold };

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
      {/* the rows and the line under them come together once the list is read: the line drawn first would be pushed down by the rows that come (D40) */}
      {(loose !== undefined || failed) && (
        <div className="flex flex-col px-page">
          {loose !== undefined && loose.length > 0 && (
            <PartList list={SOMEDAY_LIST} rows={loose} whole={someday} ctx={ctx} />
          )}
          <ul>
            <AddLine
              label={m.plan_side_add()}
              rows={loose?.length ?? 0}
              onAdd={(title) => actions.addToSomeday({ title, category: "todo" })}
            />
          </ul>
          {groups?.map((group) => (
            <EventGroup key={group.key} group={group} ctx={ctx} />
          ))}
        </div>
      )}
      {floating !== undefined && <CarriedRow title={floating.item.title} point={floating.point} />}
    </section>
  );
}
