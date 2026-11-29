import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { hourName } from "~/entities/plan-item/index.ts";
import { useChosenDayStart } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AppBar, ListRow } from "~/shared/ui/index.ts";

const LIST = "divide-y divide-border overflow-hidden rounded-surface border border-border bg-card";

/** The hours a day can begin at: from midnight to eleven in the morning, the way a day is said to begin. */
const HOURS = Array.from({ length: 12 }, (_, hour) => hour);

/** Choosing the hour the day begins at. A choice saves and goes back to where the screen was opened from (the same way the place of the weather is chosen). */
export function DayStartPage() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { hour, choose } = useChosenDayStart();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = (): void =>
    canGoBack ? router.history.back() : void router.navigate({ to: "/settings", replace: true });
  return (
    <main className="w-full pb-6">
      <AppBar title={m.settings_day_start()} backLabel={m.common_back()} onBack={leave} />
      <div className="flex flex-col gap-4 px-page pt-4">
        {failed && (
          <p role="alert" className="text-label text-destructive">
            {m.settings_day_start_error()}
          </p>
        )}
        <ul className={LIST}>
          {HOURS.map((each) => (
            <li key={each}>
              <ListRow
                title={hourName(each)}
                selected={each === hour}
                disabled={pending}
                onClick={() => {
                  if (each === hour) return leave();
                  setPending(true);
                  setFailed(false);
                  void choose(each).then((saved) => {
                    setPending(false);
                    if (saved) leave();
                    else setFailed(true);
                  });
                }}
              />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
