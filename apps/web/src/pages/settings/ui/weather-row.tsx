import { useHomeRegion } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { SettingsRow } from "./settings-row.tsx";

/** The settings' way to the weather, with the place chosen when there is one. */
export function WeatherRow() {
  const { region } = useHomeRegion();
  return (
    <SettingsRow
      to="/settings/weather"
      label={m.weather_settings()}
      {...(region === undefined ? {} : { detail: region.name })}
    />
  );
}
