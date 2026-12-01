import { regionOf } from "@nabom/domain";
import { useId, useState } from "react";
import { RegionList } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  BottomSheet,
  Button,
  DrawerTitle,
  ExternalLink,
  Input,
  Switch,
} from "~/shared/ui/index.ts";
import { OutdoorAsk } from "./outdoor-ask.tsx";
import { PLACE_MAX, type ScheduleFields } from "../model/schedule-fields.ts";
import { PickRow } from "./pick-row.tsx";
import { Tile, Tiles } from "./tile.tsx";

/** The address the device's map app finds the written place by: the app is not given a map, the device is given the search. */
export const mapAddressOf = (place: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`;

/**
 * Where a plan is, as a group of tiles: the place as text (100 characters, none when it is empty), `지도 열기` once there is
 * one, `야외` (a switch that starts off) and, when there is a place, the region it is in when that is not where the person
 * lives: a row that opens the list of cities, counties and districts with its search (the same list as the weather's
 * place in the settings). A place is text and nothing more.
 */
export function PlaceFields({
  fields,
  onPatch,
}: {
  readonly fields: ScheduleFields;
  readonly onPatch: (fields: Partial<ScheduleFields>) => void;
}) {
  const outdoorId = useId();
  const placeId = useId();
  const [choosing, setChoosing] = useState(false);
  const written = fields.place.trim() !== "";
  const region = fields.region === "" ? undefined : regionOf(fields.region);
  return (
    <Tiles>
      <Tile className="flex flex-col gap-1 px-4 py-2">
        <label htmlFor={placeId} className="text-caption text-muted-foreground">
          {m.plan_place_label()}
        </label>
        <Input
          id={placeId}
          autoComplete="off"
          enterKeyHint="done"
          value={fields.place}
          maxLength={PLACE_MAX}
          onChange={(event) => {
            const place = event.target.value;
            onPatch(place.trim() === "" ? { place, region: "" } : { place });
          }}
          className="h-9 min-h-0 rounded-none border-0 bg-transparent p-0 text-body font-bold shadow-none focus-visible:border-0 focus-visible:ring-0 md:text-base"
        />
      </Tile>
      {written && (
        <Tile>
          <ExternalLink
            href={mapAddressOf(fields.place)}
            label={m.plan_place_map_label({ place: fields.place.trim() })}
            className="px-4 no-underline"
          >
            {m.plan_place_map()}
          </ExternalLink>
        </Tile>
      )}
      <Tile className="px-4">
        <div className="relative flex min-h-row items-center justify-between gap-3">
          {/* the label reaches over the whole row (48px tall): a press anywhere on it turns the switch, which is above it; its words are the switch's name */}
          <label
            id={`${outdoorId}-name`}
            htmlFor={outdoorId}
            className="text-body after:absolute after:inset-0"
          >
            {m.plan_outdoor_label()}
          </label>
          <Switch
            id={outdoorId}
            labelledBy={`${outdoorId}-name`}
            checked={fields.outdoor}
            onCheckedChange={(outdoor) => onPatch({ outdoor })}
          />
        </div>
        <OutdoorAsk outdoor={fields.outdoor} />
      </Tile>
      {written && (
        <Tile>
          <PickRow
            label={m.plan_region_label()}
            value={region?.name ?? m.plan_region_own()}
            onPress={() => setChoosing(true)}
          />
        </Tile>
      )}
      <BottomSheet open={choosing} onOpenChange={setChoosing}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{m.plan_region_label()}</DrawerTitle>
          <Button
            variant="outline"
            size="touch"
            disabled={fields.region === ""}
            onClick={() => {
              onPatch({ region: "" });
              setChoosing(false);
            }}
          >
            {m.plan_region_own()}
          </Button>
          <RegionList
            selected={fields.region === "" ? undefined : fields.region}
            disabled={false}
            onChoose={(code) => {
              onPatch({ region: code });
              setChoosing(false);
            }}
          />
        </div>
      </BottomSheet>
    </Tiles>
  );
}
