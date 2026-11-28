import { type Place, type PlaceChange } from "./values.ts";

/** A place as written: its text trimmed, its city, county or district kept as it is. */
export const trimmed = (place: PlaceChange): PlaceChange => ({
  text: place.text.trim(),
  ...(place.region === undefined ? {} : { region: place.region }),
});

/** The place a new plan is written with: text of no characters (after trimming) is no place. */
export const writtenPlace = (place: PlaceChange | undefined): Place | undefined => {
  if (place === undefined) return undefined;
  const { text, region } = trimmed(place);
  return text === "" ? undefined : { text, ...(region === undefined ? {} : { region }) };
};

/**
 * What a change to a place really changes: none when it says what the place already is, text of no characters when it
 * takes the place off one that is there, otherwise the new place (it replaces the whole place, its region too).
 */
export const placeChange = (
  was: Place | undefined,
  wanted: PlaceChange | undefined,
): PlaceChange | undefined => {
  if (wanted === undefined) return undefined;
  const next = trimmed(wanted);
  if (next.text === "") return was === undefined ? undefined : { text: "" };
  return was?.text === next.text && was.region === next.region ? undefined : next;
};

/** What a change to the outdoor mark really changes: none when it says what it already is. */
export const outdoorChange = (
  was: true | undefined,
  wanted: boolean | undefined,
): boolean | undefined => (wanted === undefined || wanted === (was === true) ? undefined : wanted);
