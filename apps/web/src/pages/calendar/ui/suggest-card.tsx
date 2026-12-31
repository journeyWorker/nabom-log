import { Duration, Effect } from "effect";
import { todayOf } from "~/shared/lib/dates.ts";
import { useEffect, useRef, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { afterDelay, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  BottomSheet,
  Button,
  Field,
  FieldLabel,
  RoundCheck,
  DrawerTitle,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { Collapse, useReducedMotion } from "~/shared/ui/motion/index.ts";
import { CARD_LIMIT, useSuggestion } from "../model/use-suggestion.ts";

/** The one fold of the card: the list of what waits. */
const LIST = "list";
const REVEAL_AFTER = Duration.millis(220);

/**
 * On the first open of a new week or month, one `Alert` of the squirrel's under the calendar: what waits in 언젠가, as the
 * head of an `Accordion`. Pressing the head opens the plans to pick from and send to one day. Ignoring it changes nothing;
 * `onPromote` is the only write and runs only when a day is chosen.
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
  const reduce = useReducedMotion();
  /* the list opens below the tabs: once it has opened (200ms), bring its last line, the date button, on screen */
  useEffect(() => {
    if (!open) return;
    return afterDelay(REVEAL_AFTER, () =>
      footer.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }),
    );
  }, [open, reduce]);
  const listed = waiting.slice(0, CARD_LIMIT);
  const rest = waiting.length - listed.length;
  const send = (to: LocalDate): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        setPicking(false);
        if (yield* tryPromise(() => onPromote(chosen, to))) hide();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );
  return (
    <>
      <Collapse show={visible}>
        {/* the room around the card is the section's: `Collapse` cuts what is outside its box */}
        <section aria-label={m.suggest_title()} className="px-margin pt-1 pb-3">
          <Alert tone="brand" className="py-1">
            <Accordion
              type="single"
              collapsible
              value={open ? LIST : ""}
              onValueChange={(value) => setOpen(value === LIST)}
            >
              <AccordionItem value={LIST}>
                <AccordionTrigger className="text-body text-foreground">
                  {m.suggest_row({ count: waiting.length })}
                </AccordionTrigger>
                <AccordionContent className="pb-2">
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
                    <p className="pb-1 text-label font-normal text-muted-foreground">
                      {m.suggest_more({ count: rest })}
                    </p>
                  )}
                  <div
                    ref={footer}
                    className="flex scroll-mb-tabbar items-center justify-end gap-2 pt-1 pb-1"
                  >
                    {chosen.length === 0 && (
                      <span className="min-w-0 text-label font-normal text-muted-foreground">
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
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Alert>
        </section>
      </Collapse>
      <BottomSheet open={picking} onOpenChange={setPicking}>
        <DrawerTitle className="sr-only">{m.suggest_pick_date()}</DrawerTitle>
        <DayCalendar mode="day" min={todayOf()} onSelect={(date) => void send(date)} />
      </BottomSheet>
    </>
  );
}
