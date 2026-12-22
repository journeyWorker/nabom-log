import { Fade } from "~/shared/ui/motion/index.ts";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { RegionList, useHomeRegion } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { holdScreen } from "~/shared/lib/history/index.ts";
import { Alert, AppBar } from "~/shared/ui/index.ts";

/** Choosing the city, county or district the weather is read for. A choice saves and goes back to where the screen was opened from. */
export function RegionPage() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { region, choose } = useHomeRegion();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = (): void =>
    canGoBack
      ? router.history.back()
      : void router.navigate({ to: "/settings/weather", replace: true });
  return (
    <main className="w-full pb-6">
      <AppBar title={m.weather_region()} backLabel={m.common_back()} onBack={leave} />
      <div data-arrive className="flex flex-col gap-4 px-margin pt-4">
        <Fade fit face={failed && "error"} className="-mb-4">
          <div className="pb-4">
            <Alert tone="error" title={m.weather_region_error()} />
          </div>
        </Fade>
        <RegionList
          selected={region?.code}
          disabled={pending}
          onChoose={(code) => {
            /* the server answers later: the way back is taken then only if the person has not gone elsewhere meanwhile */
            const stayed = holdScreen(router.history);
            setPending(true);
            setFailed(false);
            void choose(code).then((saved) => {
              setPending(false);
              if (!saved) setFailed(true);
              else if (stayed()) leave();
            });
          }}
        />
      </div>
    </main>
  );
}
