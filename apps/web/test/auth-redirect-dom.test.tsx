// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  forgetSentRequests,
  openApp,
  requestsSent,
  screen,
  serverIs,
  theDay,
  useApp,
  waitFor,
} from "./support/dom.tsx";

useApp();

const SIGN_IN = "POST /api/auth/sign-in/social";
const signedOut = () =>
  serverIs({
    seed: (state) => {
      state.session = "none";
    },
  });

/** The text of the sign-in call: it says where Google is asked to send the person back (`"callbackURL":"…"`). */
const signInBodies = (): Array<string> => {
  const sent: Array<string> = [];
  const real = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    if (typeof init?.body === "string") sent.push(init.body);
    return real(input, init);
  });
  return sent;
};

const callbackIs = (body: string | undefined, path: string): boolean =>
  body?.includes(`"callbackURL":"${window.location.origin}${path}"`) === true;

/** Presses the sign-in and returns the call it made. */
const pressSignIn = async (
  user: Awaited<ReturnType<typeof openApp>>["user"],
): Promise<string | undefined> => {
  const sent = signInBodies();
  await user.click(await screen.findByRole("button", { name: m.auth_google() }));
  await waitFor(() => expect(requestsSent()).toContain(SIGN_IN));
  return sent.at(-1);
};

afterEach(() => vi.restoreAllMocks());

describe("a protected address opened by someone who is not signed in", () => {
  test.each([
    ["/routines", "/routines"],
    ["/feedback", "/feedback"],
    ["/day/2026-11-26/items/itm_a", "/day/2026-11-26/items/itm_a"],
    ["/routines?x=1", "/routines?x=1"],
  ])(
    "%s goes to the login screen, and the sign-in sends Google back to it",
    async (asked, expected) => {
      signedOut();
      const { user } = await openApp(asked);
      await screen.findByRole("button", { name: m.auth_google() });
      expect(window.location.pathname).toBe("/login");
      expect(new URLSearchParams(window.location.search).get("redirect")).toBe(expected);
      forgetSentRequests();
      expect(callbackIs(await pressSignIn(user), expected)).toBe(true);
    },
  );

  test("the first screen's own address carries nothing, and the sign-in ends at /", async () => {
    signedOut();
    const { user } = await openApp("/");
    await screen.findByRole("button", { name: m.auth_google() });
    expect(window.location.search).toBe("");
    forgetSentRequests();
    expect(callbackIs(await pressSignIn(user), "/")).toBe(true);
  });

  test.each(["//evil.example", "https://evil.example/x", "/\\evil.example", "evil.example"])(
    "a login address that asks for %s ends at /, never there",
    async (bad) => {
      signedOut();
      const { user } = await openApp(`/login?redirect=${encodeURIComponent(bad)}`);
      await screen.findByRole("button", { name: m.auth_google() });
      forgetSentRequests();
      expect(callbackIs(await pressSignIn(user), "/")).toBe(true);
    },
  );

  test("the account the invite refuses lands on the denied screen with the same address, so the next try still goes there", async () => {
    signedOut();
    const { user } = await openApp("/login?redirect=%2Froutines");
    await screen.findByRole("button", { name: m.auth_google() });
    forgetSentRequests();
    const body = await pressSignIn(user);
    expect(callbackIs(body, "/routines")).toBe(true);
    expect(body).toContain(
      `"errorCallbackURL":"${window.location.origin}/login/denied?redirect=%2Froutines"`,
    );
  });
});

describe("the login screen opened by someone who is signed in", () => {
  test("it opens the day tab", async () => {
    await openApp("/");
    await theDay();
    await openApp("/login");
    await theDay();
    expect(window.location.pathname).toBe("/day");
  });

  test("with an address asked for it opens that one", async () => {
    await openApp("/");
    await theDay();
    await openApp("/login?redirect=%2Froutines");
    await screen.findByRole("heading", { name: m.routine_section() });
    expect(window.location.pathname).toBe("/routines");
  });

  test("an address that is not this app's opens the day tab", async () => {
    await openApp("/");
    await theDay();
    await openApp("/login?redirect=%2F%2Fevil.example");
    await theDay();
    expect(window.location.pathname).toBe("/day");
    expect(window.location.hostname).not.toBe("evil.example");
  });
});

describe("a login that ended while the app was open", () => {
  test("the withdrawn invite still opens its own screen, with the address kept", async () => {
    serverIs({ scenario: "revoked" });
    await openApp("/routines");
    expect(await screen.findByText(m.auth_revoked_title())).toBeTruthy();
    expect(window.location.pathname).toBe("/login/revoked");
    expect(new URLSearchParams(window.location.search).get("redirect")).toBe("/routines");
  });

  test("the denied screen stays for a person who is signed in on the device", async () => {
    await openApp("/");
    await theDay();
    await openApp("/login/denied");
    expect(await screen.findByText(m.auth_denied_title())).toBeTruthy();
    expect(window.location.pathname).toBe("/login/denied");
  });
});
