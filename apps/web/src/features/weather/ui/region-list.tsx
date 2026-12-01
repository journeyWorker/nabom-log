import { REGIONS } from "@nabom/domain";
import { useMemo, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { Command, CommandGroup, CommandItem } from "~/shared/ui/index.ts";

const squeeze = (text: string): string => text.replaceAll(" ", "");

/** The regions by province, in the table's order, those that the search names (by the province or by the name, spaces left out). */
const grouped = (
  query: string,
): ReadonlyArray<readonly [string, ReadonlyArray<(typeof REGIONS)[number]>]> => {
  const asked = squeeze(query.trim());
  const found = REGIONS.filter(
    (region) => asked === "" || squeeze(`${region.sido}${region.name}`).includes(asked),
  );
  const bySido = new Map<string, Array<(typeof REGIONS)[number]>>();
  for (const region of found) bySido.set(region.sido, [...(bySido.get(region.sido) ?? []), region]);
  return [...bySido];
};

/**
 * The cities, counties and districts to choose a place from, as Avara's `command` in the page: the words typed narrow
 * the list (`마포` leaves 마포구), the arrow keys move along what is left and Enter chooses. The device's position is not
 * asked: the list is the 시·군·구 of the forecast's table. `selected` is the code now chosen; a press calls `onChoose`
 * and, while `disabled`, nothing is pressed.
 */
export function RegionList({
  selected,
  disabled,
  onChoose,
}: {
  readonly selected: string | undefined;
  readonly disabled: boolean;
  readonly onChoose: (code: string) => void;
}) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => grouped(query), [query]);
  const count = groups.reduce((sum, [, regions]) => sum + regions.length, 0);
  /* a reader hears how many places the words leave (the whole table, before anything is typed, is no finding) */
  const found = query.trim() === "" ? undefined : m.weather_region_found({ count });
  return (
    <Command
      label={m.weather_region_search()}
      query={query}
      onQueryChange={setQuery}
      {...(groups.length === 0
        ? { empty: m.weather_region_none() }
        : found === undefined
          ? {}
          : { found })}
    >
      {groups.map(([sido, regions]) => (
        <CommandGroup key={sido} heading={sido}>
          {regions.map((region) => (
            <CommandItem
              key={region.code}
              title={region.name}
              selected={region.code === selected}
              disabled={disabled}
              onSelect={() => onChoose(region.code)}
            />
          ))}
        </CommandGroup>
      ))}
    </Command>
  );
}
