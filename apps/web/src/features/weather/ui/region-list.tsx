import { REGIONS } from "@nabom/domain";
import { useMemo, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { ListRow, SectionTitle, TextField } from "~/shared/ui/index.ts";

const LIST = "divide-y divide-border overflow-hidden rounded-surface border border-border bg-card";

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
 * The cities, counties and districts to choose a place from, with a search over them. The device's position is not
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
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={m.weather_region_search()}
        hideLabel
        placeholder={m.weather_region_search()}
        value={query}
        onValueChange={setQuery}
      />
      {groups.length === 0 && (
        <p className="text-label text-muted-foreground">{m.weather_region_none()}</p>
      )}
      {groups.map(([sido, regions]) => (
        <section key={sido} className="flex flex-col gap-2">
          <SectionTitle>{sido}</SectionTitle>
          <ul className={LIST}>
            {regions.map((region) => (
              <li key={region.code}>
                <ListRow
                  title={region.name}
                  selected={region.code === selected}
                  disabled={disabled}
                  onClick={() => onChoose(region.code)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
