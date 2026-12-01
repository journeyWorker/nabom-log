// @vitest-environment jsdom
/**
 * The rule for layers put on as the app puts it (`Providers`: a layout effect of the app's outermost part, under React's
 * strict mode, which draws the app twice in development), over a browser history of its own: what the rule does when it
 * is drawn, before any press. React runs the layout effects of a frame from the innermost part out, so a layer in the
 * app's first frame (a router that has read its screen before the app is drawn over it) opens before the rule is on. A history with nothing before its entry is what a window opened on the app has.
 */
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  type AnyRouter,
} from "@tanstack/react-router";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { StrictMode, useLayoutEffect, useState } from "react";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { installLayerHistory, useLayerEntry } from "~/shared/lib/history/index.ts";

/** A layer open in its first frame: the back closes it. */
function Layer() {
  const [open, setOpen] = useState(true);
  useLayerEntry(open, () => setOpen(false));
  return <p data-layer={open ? "open" : "closed"} />;
}

const makeRouter = (): AnyRouter => {
  const root = createRootRoute({ component: () => <Outlet /> });
  return createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/", component: () => <p /> }),
      createRoute({ getParentRoute: () => root, path: "/layer", component: Layer }),
      createRoute({ getParentRoute: () => root, path: "/next", component: () => <p /> }),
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
    act(() => router.history.push("/next"));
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
