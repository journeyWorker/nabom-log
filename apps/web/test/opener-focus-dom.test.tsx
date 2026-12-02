// @vitest-environment jsdom
/**
 * The opener handed to a screen by the move that leaves a page opened by its address (`openerState`, D119): the frame
 * of the app (`useRestoreOpenerOnReturn`) looks for it when the router has settled, and the screen draws it a few frames
 * later (its data is read, `DayPending` stands meanwhile). The opener is given the focus when it comes, and only then is
 * it let go of the entry (review arch-036-02: letting it go first moved the router again, and that move stopped the
 * looking before the opener was drawn).
 */
import "./support/dom-env.ts";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useNavigate,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { openerProps, openerState, useRestoreOpenerOnReturn } from "~/shared/lib/opener-focus.ts";

afterEach(cleanup);

/** The screen's opener comes after `frames` frames, as a day's 돌아보기 comes once the day is read. */
function LateDoor({ frames }: { readonly frames: number }) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    let left = frames;
    let frame = 0;
    const tick = (): void => {
      if ((left -= 1) <= 0) setDrawn(true);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [frames]);
  return drawn ? (
    <button type="button" {...openerProps("door")}>
      door
    </button>
  ) : (
    <p>reading</p>
  );
}

/** The page opened by its address; its way out goes to the screen it belongs to, handing it the opener. */
function Page() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate({ to: "/day", state: openerState("door") })}>
      close
    </button>
  );
}

const makeRouter = () => {
  const root = createRootRoute({
    component: function Frame() {
      useRestoreOpenerOnReturn();
      return <Outlet />;
    },
  });
  const day = createRoute({
    getParentRoute: () => root,
    path: "/day",
    component: () => <LateDoor frames={5} />,
  });
  const page = createRoute({ getParentRoute: () => root, path: "/review", component: Page });
  return createRouter({
    routeTree: root.addChildren([day, page]),
    history: createMemoryHistory({ initialEntries: ["/review"] }),
  });
};

describe("app.review.15: the opener handed to the screen is given the focus when the screen draws it late", () => {
  test("app.review.15: the look back opened by its address and closed gives the focus to 돌아보기 drawn five frames after the day settles", async () => {
    const router = makeRouter();
    render(<RouterProvider router={router} />);
    await act(async () => {
      (await screen.findByRole("button", { name: "close" })).click();
    });
    const door = await screen.findByRole("button", { name: "door" });
    await waitFor(() => expect(document.activeElement).toBe(door));
    // taken once: the entry no longer hands it
    expect("opener" in router.state.location.state).toBe(false);
  });
});
