import { describe, expect, test } from "vite-plus/test";
import { BREAKING_CONTRACTS, CONTRACT_VERSION, MIN_CLIENT_CONTRACT } from "../src/client.ts";

describe("the versions of the contract", () => {
  test("app.client.policy: the oldest app the server reads is the last version that broke old apps, never a version later than the server's", () => {
    expect(MIN_CLIENT_CONTRACT).toBe(BREAKING_CONTRACTS.at(-1));
    expect(MIN_CLIENT_CONTRACT).toBeLessThanOrEqual(CONTRACT_VERSION);
    // a version is listed once, in order, and none is ahead of the server's
    expect([...BREAKING_CONTRACTS]).toEqual(
      [...new Set(BREAKING_CONTRACTS)].toSorted((a, b) => a - b),
    );
    expect(Math.max(...BREAKING_CONTRACTS)).toBeLessThanOrEqual(CONTRACT_VERSION);
  });
});
