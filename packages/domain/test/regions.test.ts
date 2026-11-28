import { Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { REGIONS, regionOf } from "../src/regions.ts";
import { ChosenRegion, Place, PlaceInput } from "../src/schedule/values.ts";

describe("the region table", () => {
  test("schedule.place.11: each city, county and district of the table is there once with a five-digit code, a place keeps only a code of the table", () => {
    expect(REGIONS.length).toBeGreaterThan(200);
    expect(new Set(REGIONS.map((region) => region.code)).size).toBe(REGIONS.length);
    for (const region of REGIONS) {
      expect(region.code).toMatch(/^\d{5}$/);
      expect(region.sido.length).toBeGreaterThan(0);
      expect(region.name.length).toBeGreaterThan(0);
    }
    expect(regionOf("50110")).toMatchObject({ sido: "제주특별자치도", name: "제주시" });
    expect(regionOf("11110")).toMatchObject({ sido: "서울특별시", name: "종로구" });
    // a city of general districts has a row for each district
    expect(REGIONS.filter((region) => region.name.startsWith("수원시 ")).length).toBe(4);
    const decode = Schema.decodeUnknownResult(PlaceInput);
    expect(decode({ text: "책방", region: "50110" })._tag).toBe("Success");
    for (const region of ["", "5011", "5011000000", "99999", "제주시"])
      expect(decode({ text: "책방", region })._tag, region).toBe("Failure");
    expect(Schema.decodeUnknownResult(ChosenRegion)("11110")._tag).toBe("Success");
    // what was written stays readable if the table changes: a code of five digits reads, the table or not
    expect(Schema.decodeUnknownResult(Place)({ text: "책방", region: "99999" })._tag).toBe(
      "Success",
    );
  });
});
