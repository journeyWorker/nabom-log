// @vitest-environment jsdom
/**
 * The way back a screen takes later than the press that asked for it: once its page's exit has played (150ms), or once
 * its write has answered. It is taken only while the person is still there: one who moved in the meantime (the phone's
 * back, a tab, another row beside the page) is where they went, and is not taken one screen further.
 */
import { act } from "@testing-library/react";
import { http } from "msw";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
// the file itself and not the slice's index: the index opens the device's store as it is read, before the harness below has one
import { placeAddress } from "~/entities/plan-item/model/place-address.ts";
import { m } from "~/shared/i18n/index.ts";
import { weekdayShortLabel } from "~/shared/lib/dates.ts";
import type * as PageSlide from "~/shared/ui/motion/page-slide.ts";
import {
  device,
  deviceReadsAgain,
  deviceStopsAnswering,
  goTo,
  mockState,
  openApp,
  pageOfPlan,
  screen,
  serverUses,
  settle,
  untilSettled,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

/** While `held`, the end of a page's exit animation does nothing: `end` is the leaving page's latest callback. */
const exit = vi.hoisted((): { held: boolean; end: (() => void) | undefined } => ({
  held: false,
  end: undefined,
}));

vi.mock("~/shared/ui/motion/page-slide.ts", async (original) => {
  const real = await original<typeof PageSlide>();
  const usePageSlide: typeof PageSlide.usePageSlide = (inline, reduce, leaving, onLeft) => {
    if (exit.held && leaving) exit.end = onLeft;
    return real.usePageSlide(inline, reduce, leaving, exit.held ? () => {} : onLeft);
  };
  return { usePageSlide };
});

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
  waitFor(() => expect(window.location.pathname).toBe(path), { timeout: 10_000 });

/**
 * From here on a leaving page's exit ends when the test says and not 150ms after the press, so what the test does in
 * between is in between on any machine. The returned function ends it and says which moves of the history that asked for.
 */
const holdExit = async (): Promise<() => ReadonlyArray<string>> => {
  // dynamic on purpose: this launch's router
  const { router } = await import("~/app/router.tsx");
  exit.held = true;
  return () => {
    const end = exit.end;
    if (end === undefined) throw new Error("no page is leaving");
    // the two moves of a way back: back, or the fallback in the page's place
    const back = vi.spyOn(router.history, "back");
    const replace = vi.spyOn(router.history, "replace");
    act(() => end());
    const moves = [
      ...back.mock.calls.map(() => "back"),
      ...replace.mock.calls.map(() => "replace"),
    ];
    back.mockRestore();
    replace.mockRestore();
    return moves;
  };
};

/**
 * From here on the next screen is drawn late, as a browser draws it: the router moves between screens in a view
 * transition, whose update runs once the old screen is captured, so the page that is left is still there a while. jsdom
 * has no view transition and draws at once. Here it is drawn when the returned function is called.
 */
const drawsLate = (): (() => void) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: (asked: (() => Promise<void>) | { readonly update: () => Promise<void> }) => {
      const drawn = promise.then(typeof asked === "function" ? asked : asked.update);
      return { ready: drawn, finished: drawn, updateCallbackDone: drawn, skipTransition: () => {} };
    },
  });
  return resolve;
};

afterEach(() => {
  exit.held = false;
  exit.end = undefined;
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
    const draw = drawsLate();
    const exitEnds = await holdExit();
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    act(() => window.history.back());
    await at("/settings/tokens");
    expect(exitEnds()).toEqual([]);
    await act(async () => draw());
    expect(window.location.pathname).toBe("/settings/tokens");
  });

  test("a screen gone to while the page leaves stays, with a screen before the page and without", async () => {
    for (const before of [["/settings/tokens"], []]) {
      exit.held = false;
      exit.end = undefined;
      Reflect.deleteProperty(document, "startViewTransition");
      const { user } = await onNewKey(...before);
      const draw = drawsLate();
      const exitEnds = await holdExit();
      await user.click(screen.getByRole("button", { name: m.common_back() }));
      // not waited for: it is over once the screen is drawn
      // dynamic on purpose: this launch's router
      const { router } = await import("~/app/router.tsx");
      let going: Promise<void> | undefined;
      act(() => {
        going = router.navigate({ to: "/growth" });
      });
      await at("/growth");
      expect(exitEnds()).toEqual([]);
      await act(async () => {
        draw();
        await going;
      });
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
    const exitEnds = await holdExit();
    act(() => close.click());
    // the body of the column, which steps a tenth of the way out
    const body = () => column().querySelector("header")?.nextElementSibling as HTMLElement;
    await waitFor(() => expect(body().style.transform).toBe("translateX(10%)"));
    // the other row's `날짜에 놓기`: its place takes this one's, as the list opens it
    await act(() => router.navigate({ ...placeAddress([second.id]), replace: true }));
    expect(exitEnds()).toEqual([]);
    expect(window.location.pathname).toBe("/someday/place");
    expect(decodeURIComponent(window.location.search)).toContain(second.id);
    // the body that had stepped out is at its place again
    await waitFor(() => expect(body().style.transform).toMatch(/^(none|translateX\(0%\))$/));
  });

  test("a plan saved goes back to the day it was opened from", async () => {
    const { user } = await openApp("/day");
    await goTo(pageOfPlan());
    const title = await screen.findByRole("textbox", { name: m.day_title_label() });
    await user.type(title, "!");
    await user.click(screen.getByRole("button", { name: m.common_save() }));
    await at("/day");
  });

  test("a plan deleted from its question goes back to the day", async () => {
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

/** The server answers nothing from here until the returned function is called: a write that is on its way. */
const serverHolds = (): (() => void) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  serverUses(
    http.all("*/v1/*", async () => {
      await promise;
    }),
  );
  return resolve;
};

/** The column of the 할 일 tab that is named `name`. */
const column = (name: string): HTMLElement => screen.getByRole("complementary", { name });

/**
 * The write has ended (the server has it: `kept`) and the screen has done what it does then, to stand at `path`. That
 * the person stays shows nothing of its own, so the write is what is waited for, however slow the machine is, and then
 * more than a page's exit (150ms), after which the way back would have been taken.
 */
const written = async (path: string, kept: () => boolean): Promise<void> => {
  await waitFor(() => expect(kept()).toBe(true), { timeout: 20_000 });
  await untilSettled();
  await at(path);
};

/**
 * The stopped store answers. The stand-ins are taken off too, before what waited runs: a stand-in met inside the store's
 * own transaction would end that transaction and lose the write.
 */
const storeAnswers = (store: { readonly answer: () => void }): void => {
  store.answer();
  deviceReadsAgain();
};

/*
 * A way back that follows a write. Each is run twice: left alone it goes back as it did, and a person who has gone
 * elsewhere while it was written stays there.
 */
describe("a write that ends after the person has gone leaves them where they went", () => {
  for (const moved of [false, true]) {
    const what = moved ? "the person who left meanwhile stays" : "the screen goes back";

    test(`the day's first hour, written: ${what}`, async () => {
      const { user } = await openApp("/day");
      await goTo("/settings");
      await goTo("/settings/day-start");
      const five = await screen.findByRole("option", { name: `${m.time_am()} 5시` });
      await user.click(five);
      await waitFor(() => expect(five.getAttribute("aria-selected")).toBe("true"));
      const answer = serverHolds();
      await user.click(screen.getByRole("button", { name: m.common_save() }));
      if (moved) {
        act(() => window.history.back());
        await at("/settings");
      }
      answer();
      await written("/settings", () => mockState().weather.dayStart === 5);
    });

    test(`the weather's place, chosen: ${what}`, async () => {
      const { user } = await openApp("/day");
      await goTo("/settings/weather");
      await goTo("/settings/weather/region");
      await user.type(
        await screen.findByRole("combobox", { name: m.weather_region_search() }),
        "마포",
      );
      const before = mockState().weather.homeRegion;
      const answer = serverHolds();
      await user.click(await screen.findByRole("option", { name: /마포구/ }));
      if (moved) {
        act(() => window.history.back());
        await at("/settings/weather");
      }
      answer();
      await written("/settings/weather", () => mockState().weather.homeRegion !== before);
    });

    test(`the last to-do in hand, put on a day: ${what}`, async () => {
      device.viewport(1000, 740);
      const { user } = await openApp("/someday");
      const [first, second, third] = mockState().items.filter(
        (item) => item.placement.kind === "someday",
      );
      if (first === undefined || second === undefined || third === undefined)
        throw new Error("the seed has three to-dos");
      // dynamic on purpose: the router is this launch's own (`openApp` reads the modules anew)
      const { router } = await import("~/app/router.tsx");
      await act(() => router.navigate(placeAddress([first.id, second.id])));
      const put = async (): Promise<void> =>
        user.click(
          await waitFor(() =>
            within(column(m.plan_sheet_title())).getByRole("button", {
              name: m.plan_sheet_untimed(),
            }),
          ),
        );
      await put();
      await waitFor(() => expect(column(m.plan_sheet_title()).textContent).toContain(second.title));
      const store = await deviceStopsAnswering();
      await put();
      if (moved) await act(() => router.navigate({ ...placeAddress([third.id]), replace: true }));
      storeAnswers(store);
      await written(moved ? "/someday/place" : "/someday", () =>
        mockState().items.some(
          (item) => item.title === second.title && item.placement.kind !== "someday",
        ),
      );
    });

    test(`a routine added in the column: ${moved ? "another name typed meanwhile has its own form" : what}`, async () => {
      device.viewport(1000, 740);
      const { user } = await openApp("/someday");
      const line = await screen.findByRole("textbox", { name: m.someday_routine_line() });
      await user.type(line, "산책{Enter}");
      const form = within(await waitFor(() => column(m.routine_add())));
      await user.click(await form.findByRole("button", { name: weekdayShortLabel(1) }));
      const store = await deviceStopsAnswering();
      await user.click(form.getByRole("button", { name: m.common_add() }));
      if (moved) await user.type(line, "걷기{Enter}");
      storeAnswers(store);
      await written(moved ? "/someday/routines/new" : "/someday", () =>
        mockState().routine.routines.some((routine) => routine.name === "산책"),
      );
      if (moved) {
        const name = within(column(m.routine_add())).getByRole("textbox", {
          name: m.routine_name_label(),
        });
        expect((name as HTMLInputElement).value).toBe("걷기");
      }
    });
  }
});
