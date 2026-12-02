// @vitest-environment jsdom
/**
 * The rule for layers put on as the app puts it (`Providers`: a layout effect of the app's outermost part, under React's
 * strict mode, which draws the app twice in development), over a browser history of its own: what the rule does when it
 * is drawn, before any press. React runs the layout effects of a frame from the innermost part out, so a layer in the
 * app's first frame (a router that has read its screen before the app is drawn over it) opens before the rule is on. A history with nothing before its entry is what a window opened on the app has.
 */
// the device's settings a screen reads (`matchMedia`: the done scene follows reduced motion), as a browser has them
import "./support/dom-env.ts";
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  type AnyRouter,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useLayoutEffect, useState } from "react";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { DoneScene } from "~/pages/calendar/ui/day/done-scene.tsx";
import { m } from "~/shared/i18n/index.ts";
import { installLayerHistory, useLayerEntry } from "~/shared/lib/history/index.ts";

/** A layer open in its first frame: the back closes it. */
function Layer() {
  const [open, setOpen] = useState(true);
  useLayerEntry(open, () => setOpen(false));
  return <p data-layer={open ? "open" : "closed"} />;
}

/** The scene of a done day, and what its ways out were asked: `돌아보기` and the closes. */
function Scene() {
  const [shown, setShown] = useState(true);
  const [counts, setCounts] = useState({ wrote: 0, closed: 0 });
  return (
    <>
      <p data-counts="">{`${counts.wrote} ${counts.closed}`}</p>
      {shown && (
        <DoneScene
          text="오늘을 다 해냈어요"
          written={false}
          onWrite={() => {
            setShown(false);
            setCounts((was) => ({ ...was, wrote: was.wrote + 1 }));
          }}
          onClose={() => {
            setShown(false);
            setCounts((was) => ({ ...was, closed: was.closed + 1 }));
          }}
        />
      )}
    </>
  );
}

const makeRouter = (): AnyRouter => {
  const root = createRootRoute({ component: () => <Outlet /> });
  return createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/", component: () => <p /> }),
      createRoute({ getParentRoute: () => root, path: "/layer", component: Layer }),
      createRoute({ getParentRoute: () => root, path: "/next", component: () => <p /> }),
      createRoute({ getParentRoute: () => root, path: "/scene", component: Scene }),
    ]),
    history: createBrowserHistory(),
  });
};

function App({ router }: { readonly router: AnyRouter }) {
  useLayoutEffect(() => installLayerHistory(router), [router]);
  return <RouterProvider router={router} />;
}

const layersOfEntry = (): unknown => (window.history.state as { layers?: unknown } | null)?.layers;

afterEach(() => {
  cleanup();
});

/* first: the window's history holds this one entry and no other */
describe("app.back.27: 앞 항목이 없는 층 항목에서 열린 앱도 움직인다", () => {
  test("app.back.27: 기록에 앞 항목이 없는 층의 항목에서 앱이 열리면 물러서지 못하는 걸음을 기다리지 않고 그 항목에서 층을 지우며 앱의 이동이 그대로 간다", async () => {
    expect(window.history.length).toBe(1);
    window.history.replaceState(
      { __TSR_index: 1, __TSR_key: "left", key: "left", layers: ["gone"] },
      "",
      "/",
    );
    const router = makeRouter();
    render(
      <StrictMode>
        <App router={router} />
      </StrictMode>,
    );
    await waitFor(() => expect(layersOfEntry()).toBeUndefined());
    act(() => {
      router.history.push("/next");
    });
    await waitFor(() => expect(window.location.pathname).toBe("/next"));
  });
});

describe("app.back.26: 첫 프레임부터 열린 층은 엄격 모드에서도 항목이 하나다", () => {
  test("app.back.26: 엄격 모드로 두 번 그려지는 앱의 첫 프레임에 열린 층은 규칙이 자식보다 늦게 서도 항목을 하나 올리고 뒤로가기에 닫힌다", async () => {
    window.history.replaceState({ __TSR_index: 0, __TSR_key: "first", key: "first" }, "", "/layer");
    const length = window.history.length;
    const router = makeRouter();
    // the router has read its screen before the app is drawn (an app drawn again over it): the screen and its layer are
    // in the app's first frame, with the part that puts the rule on
    await router.load();
    const { container } = render(
      <StrictMode>
        <App router={router} />
      </StrictMode>,
    );
    await waitFor(() => expect(layersOfEntry()).toHaveLength(1));
    expect(window.history.length).toBe(length + 1);
    act(() => window.history.back());
    await waitFor(() =>
      expect(container.querySelector("[data-layer]")?.getAttribute("data-layer")).toBe("closed"),
    );
    expect(layersOfEntry()).toBeUndefined();
    expect(window.location.pathname).toBe("/layer");
  });
});

describe("app.back.29: 해냄 장면이 사라지는 동안의 뒤로가기는 장면을 한 번만 닫는다", () => {
  test("app.back.29: 해냄 장면의 나중에를 누른 바로 뒤 장면이 사라지는 동안 뒤로가기를 누르면 장면은 한 번만 닫히고 화면과 기록 위치가 그대로다", async () => {
    window.history.replaceState({ __TSR_index: 0, __TSR_key: "scene", key: "scene" }, "", "/scene");
    const router = makeRouter();
    const { container } = render(<App router={router} />);
    await screen.findByRole("dialog");
    await waitFor(() => expect(layersOfEntry()).toHaveLength(1));
    const entries = window.history.length;
    fireEvent.click(screen.getByRole("button", { name: m.day_done_later() }));
    // the scene's fade (100ms) ends and its close is asked, and the back lands before React has taken the scene away: what
    // a loaded phone does when the back comes a moment late. `act` holds React's work until it ends, so that order is the
    // test's, not the machine's
    await act(async () => {
      // the scene's own fade is a real timer (jsdom's history steps on real timers too, so the clock cannot be faked)
      await new Promise((resolve) => setTimeout(resolve, 150));
      const landed = Promise.withResolvers<void>();
      window.addEventListener("popstate", () => landed.resolve(), { once: true });
      window.history.back();
      await landed.promise;
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(layersOfEntry()).toBeUndefined());
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(container.querySelector("[data-counts]")?.textContent).toBe("0 1");
    expect(window.location.pathname).toBe("/scene");
    expect(layersOfEntry()).toBeUndefined();
    expect(window.history.length).toBe(entries);
  });
});
