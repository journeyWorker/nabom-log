import { expect, test } from "vite-plus/test";
import { liveVersionIn, waitingIn, workersIn } from "../lib/deploy-guards.ts";

const deployed = (...deployments: ReadonlyArray<Readonly<Record<string, number>>>): string =>
  JSON.stringify({
    deployments: deployments.map((versions) => ({
      versions: Object.entries(versions).map(([version_id, percentage]) => ({
        version_id,
        percentage,
      })),
    })),
  });

test("a deploy goes back to the version that takes all the traffic now, not to an older deployment's", () => {
  expect(liveVersionIn(deployed({ now: 100 }, { before: 100 }))).toEqual({ version: "now" });
  expect(liveVersionIn(deployed({ idle: 0, now: 100 }))).toEqual({ version: "now" });
});

test.each([
  ["what cf printed is not its list", "Aborted.", /was not read/],
  ["the Worker has no deployment", deployed(), /no version takes traffic/],
  ["the traffic is split", deployed({ a: 60, b: 40 }), /split \(a 60%, b 40%\)/],
])("a deploy has no version to go back to when %s", (_, printed, why) => {
  expect(liveVersionIn(printed)).toEqual({ refused: expect.stringMatching(why) });
});

test("what is not cf's list of waiting migrations is not read as none waiting", () => {
  expect(waitingIn("Aborted.")).toBeUndefined();
  expect(waitingIn('{"Name":"0001"}')).toBeUndefined();
  expect(waitingIn("[]")).toEqual([]);
});

test("what is not cf's list of Workers is not read as a Worker that is not there", () => {
  expect(workersIn("Aborted.")).toBeUndefined();
  expect(workersIn('[{"id":"1","name":"nabom-log","tags":[]}]')).toEqual(["nabom-log"]);
});
