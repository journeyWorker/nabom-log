import { REGIONS } from "@nabom/domain";
import { useId } from "react";
import { m } from "~/shared/i18n/index.ts";
import {
  ExternalLink,
  NativeSelect,
  NativeSelectOption,
  Switch,
  TextField,
} from "~/shared/ui/index.ts";
import { PLACE_MAX, type ScheduleFields } from "../model/schedule-fields.ts";

/** The provinces of the region table, each with its cities, counties and districts, in the table's order. */
const SIDOS = REGIONS.reduce<ReadonlyArray<{ sido: string; regions: typeof REGIONS }>>(
  (groups, region) => {
    const last = groups.at(-1);
    return last?.sido === region.sido
      ? [...groups.slice(0, -1), { sido: last.sido, regions: [...last.regions, region] }]
      : [...groups, { sido: region.sido, regions: [region] }];
  },
  [],
);

/** The address the device's map app finds the written place by: the app is not given a map, the device is given the search. */
export const mapAddressOf = (place: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`;

/**
 * Where a plan is: the place as text (100 characters, none when it is empty), `지도 열기` once there is one, the region
 * when it is not where the person lives (a place of no text has no region, so the row waits), and `야외`, a switch that
 * starts off. A place is text and nothing more.
 */
export function PlaceFields({
  fields,
  onPatch,
}: {
  readonly fields: ScheduleFields;
  readonly onPatch: (fields: Partial<ScheduleFields>) => void;
}) {
  const outdoorId = useId();
  const regionId = useId();
  const written = fields.place.trim() !== "";
  return (
    <div className="flex flex-col gap-2">
      <TextField
        label={m.plan_place_label()}
        value={fields.place}
        onValueChange={(place) => onPatch(place.trim() === "" ? { place, region: "" } : { place })}
        maxLength={PLACE_MAX}
        enterKeyHint="done"
      />
      {written && (
        <ExternalLink
          href={mapAddressOf(fields.place)}
          label={m.plan_place_map_label({ place: fields.place.trim() })}
        >
          {m.plan_place_map()}
        </ExternalLink>
      )}
      <div className="flex min-h-row items-center justify-between gap-3 border-b border-border">
        <label htmlFor={regionId} className="text-body">
          {m.plan_region_label()}
        </label>
        <NativeSelect
          id={regionId}
          size="touch"
          disabled={!written}
          value={fields.region}
          onChange={(event) => onPatch({ region: event.target.value })}
          className="min-w-0 max-w-[60%]"
        >
          <NativeSelectOption value="">{m.plan_region_own()}</NativeSelectOption>
          {SIDOS.map(({ sido, regions }) => (
            <optgroup key={sido} label={sido}>
              {regions.map((region) => (
                <NativeSelectOption key={region.code} value={region.code}>
                  {region.name}
                </NativeSelectOption>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </div>
      <div className="flex min-h-row items-center justify-between gap-3 border-b border-border">
        <label htmlFor={outdoorId} className="text-body">
          {m.plan_outdoor_label()}
        </label>
        <Switch
          id={outdoorId}
          checked={fields.outdoor}
          onCheckedChange={(outdoor) => onPatch({ outdoor })}
        />
      </div>
    </div>
  );
}
