import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { NotifyRow, useHomeRegion } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { AppBar } from "~/shared/ui/index.ts";
import { SettingsRow } from "./settings-row.tsx";

const LIST = "divide-y divide-border overflow-hidden rounded-surface border border-border bg-card";

/** The settings' weather: the place the weather is read for, the notifications of rain and snow on this device, and where the weather comes from. */
export function WeatherPage() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { region } = useHomeRegion();
  return (
    <main className="w-full pb-6">
      <AppBar
        title={m.weather_settings()}
        backLabel={m.common_back()}
        onBack={() =>
          canGoBack
            ? router.history.back()
            : void router.navigate({ to: "/settings", replace: true })
        }
      />
      <div className="flex flex-col gap-4 px-page pt-4">
        <ul className={LIST}>
          <SettingsRow
            to="/settings/weather/region"
            label={m.weather_region()}
            detail={region === undefined ? m.weather_region_unset() : region.name}
            chevron
          />
          <NotifyRow regionChosen={region !== undefined} />
        </ul>
        <p className="text-caption text-muted-foreground">{m.weather_source()}</p>
      </div>
    </main>
  );
}
