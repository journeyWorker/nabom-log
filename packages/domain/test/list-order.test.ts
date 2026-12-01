import { describe, expect, test } from "vite-plus/test";
import { arrange, listOf, orderRefusal, reorderPart } from "../src/index.ts";

const same = (key: string) => key;

describe("the order of a list (D100)", () => {
  test("schedule.list-order.08: the rows the order names stand first in its order, the rest after them as they were, a name of no row passed over", () => {
    const written = ["a", "b", "c", "d"];
    expect(arrange(written, ["c", "gone", "a"], same)).toEqual(["c", "a", "b", "d"]);
    // a row written after the order (`우유 사기`) is the last; one done or postponed keeps its place (its name is in the order)
    expect(arrange([...written, "milk"], ["d", "c", "b", "a"], same)).toEqual([
      "d",
      "c",
      "b",
      "a",
      "milk",
    ]);
    expect(arrange(written, undefined, same)).toBe(written);
    expect(orderRefusal(["a", "a"])).toBe("order-repeats");
    expect(orderRefusal(Array.from({ length: 501 }, (_, at) => `r${at}`))).toBe("order-too-long");
    expect(orderRefusal(Array.from({ length: 500 }, (_, at) => `r${at}`))).toBeUndefined();
    expect(listOf("day:2026-02-30")).toBeUndefined();
    expect(listOf("children:ser_x/2026-12-01")).toEqual({
      kind: "children",
      key: "ser_x/2026-12-01",
    });
  });

  test("schedule.list-order.09: a part of the list put in a new order leaves the rows it does not show in their places", () => {
    // the band of the timetable shows the plans with no time (a, c, e); b and d are at a time and stay where they are
    expect(reorderPart(["a", "b", "c", "d", "e"], ["e", "a", "c"])).toEqual([
      "e",
      "b",
      "a",
      "d",
      "c",
    ]);
    // the first three of the coming days: the fourth on keep their order and places
    expect(reorderPart(["a", "b", "c", "d", "e", "f"], ["c", "a", "b"])).toEqual([
      "c",
      "a",
      "b",
      "d",
      "e",
      "f",
    ]);
  });
});
