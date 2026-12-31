/**
 * What a waiting write of the schedule says, read out of the row the device's store kept, for `overlay.ts` to draw.
 */
import { PlanItem as PlanItemSchema } from "@nabom/contract";
import { Category, ItemParent, KeptWhen, PlaceChange, Placement, Rrule, When } from "@nabom/domain";
import { Option, Schema } from "effect";
import type { PlanItem } from "~/shared/api/index.ts";

export type Input = Readonly<Record<string, unknown>>;

/* a row's input is what the device's store kept: a part that has not the shape of its Schema counts as not written. The
   values are not held to the Schema's checks (a length, an id's form): that is the server's to refuse */
const reader = <S extends Schema.ConstraintDecoder<unknown>>(schema: S) => {
  const decode = Schema.decodeUnknownOption(schema, { disableChecks: true });
  return (value: unknown): S["Type"] | undefined => Option.getOrUndefined(decode(value));
};
export const readInput = reader(Schema.Record(Schema.String, Schema.Unknown));
export const readSeen = reader(PlanItemSchema);
export const readPlacement = reader(Placement);
const readPlace = reader(PlaceChange);
export const readWhen = reader(When);
export const readKeptWhen = reader(KeptWhen);
export const readCategory = reader(Category);
export const readParent = reader(ItemParent);
export const readRrule = reader(Rrule);

export const str = (input: Input, key: string): string => String(input[key]);

/** A place as the rule writes it: its text trimmed, none when nothing is left. */
const writtenPlace = (place: PlaceChange | undefined): PlanItem["place"] => {
  if (place === undefined) return undefined;
  const text = place.text.trim();
  return text === ""
    ? undefined
    : { text, ...(place.region === undefined ? {} : { region: place.region }) };
};

/** The place and the outdoor mark after a change: none given keeps them, an empty text and `false` take them off. */
export const placeAndOutdoor = (
  was: Pick<PlanItem, "place" | "outdoor">,
  input: Input,
): Pick<PlanItem, "place" | "outdoor"> => {
  const change = readPlace(input["place"]);
  const place = change === undefined ? was.place : writtenPlace(change);
  const outdoor =
    input["outdoor"] === undefined ? was.outdoor : input["outdoor"] === true ? true : undefined;
  return {
    ...(place === undefined ? {} : { place }),
    ...(outdoor === undefined ? {} : { outdoor }),
  };
};
