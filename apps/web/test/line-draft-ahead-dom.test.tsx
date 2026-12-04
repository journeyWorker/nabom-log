// @vitest-environment jsdom
/**
 * The words of the writing lines read before the first screen (`bringLineDraftsAhead`, QA 2026.12.04-2 P3-5) are the
 * words of the person whose store is open, and of nobody after them (code review 2026.12.04-3 arch-043-01): a sign-out
 * or another account takes them with the rest of what is drawn of the person, what is typed for one account is never
 * kept for another, a line the device had no words for when they were read still takes the words another window wrote
 * since, and a store that cannot be read for them opens the app as it would without them.
 */
import "./support/dom-env.ts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { forgetReads, viewerQuery } from "~/shared/auth/index.ts";
import { closeDeviceStore, openDeviceStore, openStore } from "~/shared/outbox/db.ts";
import { saveDraft } from "~/shared/outbox/drafts.ts";
import { pageDraftKey } from "~/shared/outbox/page-draft.ts";
import { bringLineDraftsAhead } from "~/shared/outbox/line-drafts-ahead.ts";
import { useLineDraft } from "~/shared/outbox/use-line-draft.ts";
import { AddLine } from "~/shared/ui/add-line.tsx";
import { deleteAllDatabases } from "./support/device-store.ts";

const A = { id: "usr_a", name: "또뚱이", operator: false };
const B = { id: "usr_b", name: "똥구리", operator: false };
const LINE = "day:2026-12-04";
const KEY = pageDraftKey(`line:${LINE}`);

/** The device's store is `who`'s, and the app knows them signed in. */
const signedIn = (who: typeof A): QueryClient => {
  localStorage.setItem("nabom.lastViewer", JSON.stringify(who));
  openDeviceStore(who.id);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(viewerQuery.queryKey, who);
  return client;
};

const wrapper =
  (client: QueryClient) =>
  ({ children }: { readonly children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);

afterEach(async () => {
  const client = new QueryClient();
  await forgetReads(client);
  closeDeviceStore();
  await deleteAllDatabases();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("app.pwa.30: the words read ahead for the writing lines are the open person's only", () => {
  test("app.pwa.30: after a sign-out the words the device had are not on the line of the next sign-in", async () => {
    const client = signedIn(A);
    await saveDraft(A.id, KEY, JSON.stringify({ text: "지운 초안" }));
    await bringLineDraftsAhead();
    /* the sign-out: what is drawn of the person goes, and so does their store */
    await forgetReads(client);
    closeDeviceStore();
    await deleteAllDatabases();
    const again = signedIn(A);
    const { result } = renderHook(() => useLineDraft(LINE), { wrapper: wrapper(again) });
    expect(result.current.kept).not.toBe("지운 초안");
  });

  test("app.pwa.30: what is typed on a line while another account's store is open is not on that line when the first account comes back", async () => {
    signedIn(A);
    await bringLineDraftsAhead();
    const other = signedIn(B);
    const typed = renderHook(() => useLineDraft(LINE), { wrapper: wrapper(other) });
    typed.result.current.keep("B의 글");
    typed.unmount();
    const back = signedIn(A);
    const { result } = renderHook(() => useLineDraft(LINE), { wrapper: wrapper(back) });
    expect(result.current.kept).not.toBe("B의 글");
  });

  test("app.pwa.30: a line the device had no words for when they were read ahead takes the words another window wrote since", async () => {
    const client = signedIn(A);
    await bringLineDraftsAhead();
    /* another window of the device writes on that day's line after this one opened */
    await saveDraft(A.id, KEY, JSON.stringify({ text: "다른 창 글" }));
    const Line = () =>
      createElement(AddLine, {
        label: "일정 추가",
        draft: useLineDraft(LINE),
        rows: 0,
        onAdd: () => true,
      });
    render(createElement(Line), { wrapper: wrapper(client) });
    await waitFor(() =>
      expect(screen.getByRole<HTMLInputElement>("textbox", { name: "일정 추가" }).value).toBe(
        "다른 창 글",
      ),
    );
  });

  test("app.pwa.30: a store whose drafts cannot be read for the lines leaves the opening of the app as it is", async () => {
    signedIn(A);
    const store = openStore()?.store;
    if (store === undefined) throw new Error("the store is open");
    vi.spyOn(store.drafts, "where").mockImplementation(() => {
      throw new Error("the drafts cannot be read");
    });
    await expect(bringLineDraftsAhead()).resolves.toBeUndefined();
  });
});
