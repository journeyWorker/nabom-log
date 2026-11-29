import { describe, expect, test } from "vite-plus/test";
import { counted, makeBudget, PUSH_RESERVE, SUBREQUEST_LIMIT } from "../src/budget.ts";

describe("the outgoing requests of a Cron run", () => {
  test("cron.budget.01: the weather and the rest stop where the notices' share begins, the notices go on to the limit, and a new run starts again", async () => {
    const budget = makeBudget();
    budget.begin();
    let made = 0;
    const fetch = counted(budget, "weather", () => Promise.resolve(++made));
    const settled = await Promise.allSettled(
      Array.from({ length: SUBREQUEST_LIMIT }, () => fetch()),
    );
    expect(settled.filter((each) => each.status === "fulfilled")).toHaveLength(
      SUBREQUEST_LIMIT - PUSH_RESERVE,
    );
    expect(made).toBe(SUBREQUEST_LIMIT - PUSH_RESERVE);
    const other = counted(budget, "other", () => Promise.resolve("calendar"));
    await expect(other()).rejects.toThrow(/used up/);
    const push = counted(budget, "push", () => Promise.resolve("sent"));
    for (let n = 0; n < PUSH_RESERVE; n += 1) expect(await push()).toBe("sent");
    await expect(push()).rejects.toThrow(/used up/);
    expect(budget.used()).toBe(SUBREQUEST_LIMIT);
    budget.begin();
    const next = made + 1;
    expect(await fetch()).toBe(next);
  });

  test("cron.budget.02: outside a run nothing is counted: a person's request has its own invocation", async () => {
    const budget = makeBudget(2, 1);
    const fetch = counted(budget, "weather", () => Promise.resolve("ok"));
    for (let n = 0; n < 10; n += 1) expect(await fetch()).toBe("ok");
    budget.begin();
    budget.end();
    expect(await fetch()).toBe("ok");
    expect(budget.used()).toBe(0);
  });
});
