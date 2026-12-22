// @vitest-environment jsdom
/**
 * The way back a page takes once its exit has played (150ms). It is taken only while the history is still on the screen
 * the page began to leave: a person who moved in the meantime (the phone's back, a tab, another row beside the page)
 * is where they went, and is not taken one screen further.
 */
import { act } from "@testing-library/react";
import { delay } from "msw";
import { afterEach, describe, expect, test } from "vite-plus/test";
// the file itself and not the slice's index: the index opens the device's store as it is read, before the harness below has one
import { placeAddress } from "~/entities/plan-item/model/place-address.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  device,
  goTo,
  mockState,
  openApp,
  pageOfPlan,
  screen,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const NEW_KEY = "/settings/tokens/new";

/** The new key's page, up, with the screens before it that the addresses name. */
const onNewKey = async (...before: ReadonlyArray<string>) => {
  const path = [...before, NEW_KEY];
  const opened = await openApp(path[0]);
  for (const address of path.slice(1)) await goTo(address);
  await screen.findByRole("heading", { level: 1, name: m.tokens_form_title() });
  await settle();
  return opened;
};

const at = (path: string): Promise<void> =>
  waitFor(() => expect(window.location.pathname).toBe(path));

/**
 * From here on the next screen is drawn late, as a browser draws it: the router moves between screens in a view
 * transition, whose update runs once the old screen is captured, so the page that is left is still there a while. jsdom
 * has no view transition and draws at once.
 */
const drawsLate = (): void => {
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: (asked: (() => Promise<void>) | { readonly update: () => Promise<void> }) => {
      // longer than a page's exit (150ms): the exit ends with the page still drawn
      const drawn = delay(400).then(typeof asked === "function" ? asked : asked.update);
      return { ready: drawn, finished: drawn, updateCallbackDone: drawn, skipTransition: () => {} };
    },
  });
};

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
});

describe("a page leaves: the way back is taken only from the screen it began to leave", () => {
  test("left alone, it goes back one screen; opened by its address, it goes to its fallback", async () => {
    const { user } = await onNewKey("/settings", "/settings/tokens");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await at("/settings/tokens");
    await settle();
    expect(window.location.pathname).toBe("/settings/tokens");

    const direct = await onNewKey();
    await direct.user.click(screen.getByRole("button", { name: m.common_back() }));
    await at("/settings/tokens");
  });

  test("the phone's back while the page leaves goes back one screen, not two", async () => {
    const { user } = await onNewKey("/settings", "/settings/tokens");
    drawsLate();
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    act(() => window.history.back());
    await at("/settings/tokens");
    await settle(800);
    expect(window.location.pathname).toBe("/settings/tokens");
  });

  test("a screen gone to while the page leaves stays, with a screen before the page and without", async () => {
    for (const before of [["/settings/tokens"], []]) {
      Reflect.deleteProperty(document, "startViewTransition");
      const { user } = await onNewKey(...before);
      drawsLate();
      await user.click(screen.getByRole("button", { name: m.common_back() }));
      await goTo("/growth");
      await settle(800);
      expect(window.location.pathname).toBe("/growth");
    }
  });

  test("another row's place opened beside a leaving page stays, and the page comes back for it", async () => {
    device.viewport(1000, 740);
    await openApp("/someday");
    const [first, second] = mockState().items.filter((item) => item.placement.kind === "someday");
    if (first === undefined || second === undefined) throw new Error("the seed has two to-dos");
    // dynamic on purpose: the router is this launch's own (`openApp` reads the modules anew), which a static import is not
    const { router } = await import("~/app/router.tsx");
    await act(() => router.navigate(placeAddress([first.id])));
    const column = () => screen.getByRole("complementary", { name: m.plan_sheet_title() });
    const close = await waitFor(() =>
      within(column()).getByRole("button", { name: m.common_close() }),
    );
    await settle();
    act(() => close.click());
    // the other row's `날짜에 놓기`: its place takes this one's, as the list opens it
    await act(() => router.navigate({ ...placeAddress([second.id]), replace: true }));
    await settle();
    expect(window.location.pathname).toBe("/someday/place");
    expect(decodeURIComponent(window.location.search)).toContain(second.id);
    // the body that had started out is in the column again
    const body = column().querySelector("header")?.nextElementSibling as HTMLElement;
    await waitFor(() => expect(body.style.transform).not.toContain("100%"));
  });

  test("a plan saved goes back to the day it was opened from", async () => {
    const { user } = await openApp("/day");
    await goTo(pageOfPlan());
    const title = await screen.findByRole("textbox", { name: m.day_title_label() });
    await user.type(title, "!");
    await user.click(screen.getByRole("button", { name: m.common_save() }));
    await at("/day");
  });

  test("a plan deleted from its question goes back: the question's entry over the page is not another screen", async () => {
    const { user } = await openApp("/day");
    await goTo(pageOfPlan());
    await user.click(await screen.findByRole("button", { name: m.common_delete() }));
    const question = await screen.findByRole("alertdialog");
    await user.click(within(question).getByRole("button", { name: m.common_delete() }));
    await at("/day");
    await settle();
    expect(window.location.pathname).toBe("/day");
    expect(screen.queryByRole("textbox", { name: m.day_title_label() })).toBeNull();
  });
});
