// @vitest-environment jsdom
/**
 * What the server applied is drawn over the reads for the person who wrote it and for nobody else, and it is let go of
 * once no read a screen draws it over lacks it: a read of something that never draws a write (the access keys) does not
 * hold it for the rest of the session.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { todayOf } from "~/shared/lib/dates.ts";
import { openApp, serverSaysViewerIs, settle, useApp, waitFor } from "./support/dom.tsx";

// after the DOM support: the device store is made on import and needs the fake IndexedDB it sets up
import { viewerQuery } from "~/shared/auth/index.ts";
import { holdApplied, useSettlingRows, type AppliedWrite } from "~/shared/outbox/index.ts";

useApp();

const today = todayOf();

const applied = (owner: string, title: string): AppliedWrite => ({
  key: title,
  head: 0,
  owner,
  operation: "plan-items.create",
  input: { id: `itm_${title}`, title, category: "todo", placement: { kind: "date", on: today } },
  createdAt: Date.now(),
});

/** The titles the hook gives for `owner`, as a screen would draw them. */
const shownTo = (owner: string | undefined): ReadonlyArray<string> => {
  const Probe = () =>
    createElement(
      "p",
      null,
      useSettlingRows(owner)
        .map((row) => row.key)
        .join("|"),
    );
  const text = renderToStaticMarkup(
    createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Probe)),
  ).replace(/<[^>]+>/g, "");
  return text === "" ? [] : text.split("|");
};

describe("whose applied writes a screen draws", () => {
  test("the person's own, and nobody's while it is not known whose screen it is", () => {
    holdApplied(applied("usr_a", "A의 일정"));
    holdApplied(applied("usr_b", "B의 일정"));
    expect(shownTo("usr_a")).toEqual(["A의 일정"]);
    expect(shownTo("usr_b")).toEqual(["B의 일정"]);
    expect(shownTo(undefined)).toEqual([]);
    expect(shownTo("usr_c")).toEqual([]);
  });

  test("when the signed-in person changes, what was kept for the one before is let go", async () => {
    // dynamic on purpose, as `openApp`'s are: the app of this launch has its own copy of these modules
    await openApp("/calendar");
    const { queryClient } = await import("~/app/query-client.ts");
    const kept = await import("~/shared/outbox/index.ts");
    await waitFor(() => expect(queryClient.getQueryData(viewerQuery.queryKey)).toBeDefined());
    const first = queryClient.getQueryData(viewerQuery.queryKey);
    if (first === undefined) throw new Error("the viewer is read");
    // a read of plans that nobody has open and that is old: the write it lacks is kept for the next time it is opened
    const { planItemsList, queryKeyOf } = await import("~/shared/api/index.ts");
    queryClient.setQueryData(queryKeyOf(planItemsList, {}), { items: [] }, { updatedAt: 1 });
    kept.holdApplied(applied(first.id, "방금 올라간 일정"));
    expect(kept.appliedRows().some((row) => row.owner === first.id)).toBe(true);
    serverSaysViewerIs({ id: "usr_someone_else", name: "다른 사람" });
    await queryClient.invalidateQueries({ queryKey: ["whoami"] });
    await waitFor(() =>
      expect(kept.appliedRows().filter((row) => row.owner === first.id)).toEqual([]),
    );
  });
});

describe("how long an applied write is kept", () => {
  test("a read of what draws no write (the access keys) does not hold it once the reads a screen draws have it", async () => {
    await openApp("/calendar");
    const { queryClient } = await import("~/app/query-client.ts");
    const { tokensList, queryKeyOf } = await import("~/shared/api/index.ts");
    const kept = await import("~/shared/outbox/index.ts");
    await waitFor(() => expect(queryClient.getQueryData(viewerQuery.queryKey)).toBeDefined());
    const owner = queryClient.getQueryData(viewerQuery.queryKey)?.id;
    if (owner === undefined) throw new Error("the viewer is read");
    // the access keys were read once, and nobody has that page open
    queryClient.setQueryData(queryKeyOf(tokensList, {}), { items: [] });
    await settle(20);
    kept.holdApplied(applied(owner, "방금 올라간 일정"));
    expect(kept.appliedRows()).toHaveLength(1);
    // the screens on show read again, after the write: that is every read a write is drawn over
    await queryClient.invalidateQueries();
    await waitFor(() => expect(kept.appliedRows()).toEqual([]), { timeout: 4000 });
  });
});
