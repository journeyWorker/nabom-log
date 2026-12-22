import { Fade } from "~/shared/ui/motion/index.ts";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { hourName } from "~/entities/plan-item/index.ts";
import { useChosenDayStart } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { holdScreen } from "~/shared/lib/history/index.ts";
import { Alert, AppBar, Button, Card, TimeColumn, TimeColumns } from "~/shared/ui/index.ts";

/** The hours a day can begin at: from midnight to eleven in the morning, the way a day is said to begin (D65). */
const HOURS = Array.from({ length: 12 }, (_, hour) => ({
  value: String(hour),
  label: hourName(hour),
}));

/**
 * Choosing the hour the day begins at, on one column of the time picker (the same columns as the time sheet, D99): the
 * finger rolls it, the arrow keys and a reader choose on it (D80), and `저장` writes it and goes back to where the screen
 * was opened from. While it is written the column and the button take no press; an hour the server did not take leaves
 * the one before and says so.
 */
export function DayStartPage() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { hour, choose } = useChosenDayStart();
  const [chosen, setChosen] = useState(hour);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = (): void =>
    canGoBack ? router.history.back() : void router.navigate({ to: "/settings", replace: true });
  const save = (): void => {
    if (chosen === hour) return leave();
    /* the server answers later: the way back is taken then only if the person has not gone elsewhere meanwhile */
    const stayed = holdScreen(router.history);
    setPending(true);
    setFailed(false);
    void choose(chosen).then((saved) => {
      setPending(false);
      if (!saved) {
        setFailed(true);
        setChosen(hour);
      } else if (stayed()) leave();
    });
  };
  return (
    <main className="w-full pb-6">
      <AppBar title={m.settings_day_start()} backLabel={m.common_back()} onBack={leave} />
      <div data-arrive className="flex flex-col gap-4 px-margin pt-4">
        <Fade fit face={failed && "error"} className="-mb-4">
          <div className="pb-4">
            <Alert tone="error" title={m.settings_day_start_error()} />
          </div>
        </Fade>
        <Card className="items-center py-5">
          <div
            inert={pending}
            aria-disabled={pending || undefined}
            className={pending ? "opacity-50" : undefined}
          >
            <TimeColumns label={m.settings_day_start()}>
              <TimeColumn
                label={m.settings_day_start()}
                options={HOURS}
                value={String(chosen)}
                onChange={(next) => setChosen(Number(next))}
              />
            </TimeColumns>
          </div>
        </Card>
        <Button size="primary" className="w-full" pending={pending} onClick={save}>
          {m.common_save()}
        </Button>
      </div>
    </main>
  );
}
