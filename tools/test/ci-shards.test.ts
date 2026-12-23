/** The split of CI's test jobs (`tools/ci-shards.ts`): by the seconds each file takes, every file in one job. */
import { expect, test } from "vite-plus/test";
import { split, weigher } from "../ci-shards.ts";

const times = {
  "a-dom.test.tsx": 30,
  "b-dom.test.tsx": 20,
  "c-dom.test.tsx": 10,
  "d.test.ts": 4,
  "gone.test.ts": 2,
};

test("the jobs take even seconds and not even counts, each file in one of them", () => {
  const files = ["c-dom.test.tsx", "d.test.ts", "a-dom.test.tsx", "b-dom.test.tsx"];
  expect(split(files, 2, weigher(times), 0)).toEqual([
    ["a-dom.test.tsx", "d.test.ts"],
    ["b-dom.test.tsx", "c-dom.test.tsx"],
  ]);
  // what the first job does beside the tests is weighed too: the longer files go to the other job
  expect(split(files, 2, weigher(times), 40)[0]).toEqual(["c-dom.test.tsx", "d.test.ts"]);
});

test("a file the table has not weighs the median of its kind, and a file that is gone weighs nothing", () => {
  const weigh = weigher(times);
  expect(weigh("new-dom.test.tsx")).toBe(20);
  expect(weigh("new.test.ts")).toBe(4);
  expect(split(["a-dom.test.tsx"], 3, weigh, 0).flat()).toEqual(["a-dom.test.tsx"]);
});
