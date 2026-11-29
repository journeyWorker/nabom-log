import { todayOf } from "~/shared/lib/dates.ts";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import {
  BottomSheet,
  Button,
  Field,
  FieldLabel,
  RoundCheck,
  DrawerTitle,
  Pressable,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { CARD_LIMIT, useSuggestion } from "../model/use-suggestion.ts";

/**
 * On the first open of a new week or month, one line under the calendar: what waits in 언젠가. Pressing it opens the
 * plans to pick from and send to one day. Ignoring it changes nothing; `onPromote` is the only write and runs only
 * when a day is chosen.
 */
export function SuggestCard({
  onPromote,
}: {
  readonly onPromote: (ids: ReadonlyArray<string>, to: LocalDate) => Promise<boolean>;
}) {
  const { visible, waiting, hide } = useSuggestion();
  const [chosen, setChosen] = useState<ReadonlyArray<string>>([]);
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const footer = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() === true;
  /* the list opens below the tabs: once it has opened (150ms), bring its last line, the date button, on screen */
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(
      () =>
        footer.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }),
      160,
    );
    return () => clearTimeout(timer);
  }, [open, reduce]);
  const listed = waiting.slice(0, CARD_LIMIT);
  const rest = waiting.length - listed.length;
  const send = async (to: LocalDate) => {
    setPicking(false);
    if (await onPromote(chosen, to)) hide();
  };
  return (
    <>
      <Collapse show={visible}>
        <section aria-label={m.suggest_title()} className="px-page pt-1">
          <Pressable
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="group flex h-row w-full items-center justify-between gap-3 rounded-none text-left text-body font-bold"
          >
            {m.suggest_row({ count: waiting.length })}
            <span className="flex size-target shrink-0 items-center justify-center">
              <span className="text-label font-medium text-primary-text">
                {open ? m.common_fold() : m.common_show()}
              </span>
            </span>
          </Pressable>
          <Collapse show={open}>
            <div role="group" aria-label={m.suggest_title()} className="flex flex-col">
              {listed.map((item) => (
                <Field key={item.id} orientation="horizontal">
                  <RoundCheck
                    id={`suggest-${item.id}`}
                    checked={chosen.includes(item.id)}
                    onCheckedChange={(selected) =>
                      setChosen((was) =>
                        selected ? [...was, item.id] : was.filter((id) => id !== item.id),
                      )
                    }
                    aria-labelledby={`suggest-${item.id}-label`}
                    size="sticker"
                  />
                  <FieldLabel
                    id={`suggest-${item.id}-label`}
                    htmlFor={`suggest-${item.id}`}
                    className="min-h-target min-w-0 cursor-pointer break-words text-body font-normal leading-normal"
                  >
                    {item.title}
                  </FieldLabel>
                </Field>
              ))}
            </div>
            {rest > 0 && (
              <p className="pb-1 text-label text-muted-foreground">
                {m.suggest_more({ count: rest })}
              </p>
            )}
            <div
              ref={footer}
              className="flex scroll-mb-tabbar items-center justify-end gap-2 pt-1 pb-1"
            >
              {chosen.length === 0 && (
                <span className="min-w-0 text-label text-muted-foreground">
                  {m.suggest_pick_reason()}
                </span>
              )}
              <Button variant="ghost" size="touch" onClick={hide}>
                {m.suggest_close()}
              </Button>
              <Button
                size="primary"
                disabled={chosen.length === 0}
                onClick={() => setPicking(true)}
              >
                {m.suggest_pick_date()}
              </Button>
            </div>
          </Collapse>
        </section>
      </Collapse>
      <BottomSheet open={picking} onOpenChange={setPicking}>
        <DrawerTitle className="sr-only">{m.suggest_pick_date()}</DrawerTitle>
        <DayCalendar mode="day" min={todayOf()} onSelect={(date) => void send(date)} />
      </BottomSheet>
    </>
  );
}
