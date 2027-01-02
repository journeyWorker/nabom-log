// @vitest-environment jsdom
/** 로그인한 기기: seeing one's logins and logging another one out (#145). */
import { act, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vite-plus/test";
import { CURRENT_LOGIN } from "../mocks/account/index.ts";
import { failure } from "../mocks/envelope.ts";
import type { MockState } from "../mocks/types.ts";
import { m } from "~/shared/i18n/index.ts";
import { partsOf, todayOf } from "~/shared/lib/dates.ts";
import {
  cutConnection,
  forgetSentRequests,
  goTo,
  isDisabled,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  serverDoes,
  serverIs,
  serverTakesTime,
  serverUses,
  settle,
  useApp,
  waitFor,
  within,
  type Opened,
} from "./support/dom.tsx";

useApp();

const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";
const CHROME_PHONE = `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`;
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
/** An app opened from the home screen of an iPhone names no browser. */
const IPHONE_APP =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const LINUX_CHROME =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const { year, month, day } = partsOf(todayOf());
const TODAY = `${month}/${day}`;
/** Noon in Korea. */
const noonOf = (date: string): number => Date.parse(`${date}T03:00:00Z`);
const now = noonOf(todayOf());
const LAST_YEAR = noonOf(`${year - 1}-02-24`);

const login = (id: string, userAgent: string, lastUsedAt = now, createdAt = now) => ({
  id,
  userAgent,
  lastUsedAt,
  createdAt,
});

/** This browser, a phone that was lost and a Mac, kept in another order than they are shown in. */
const threeLogins = (state: MockState): void => {
  state.account.logins = [
    login("mac", MAC_CHROME, now - 2000),
    login("phone", CHROME_PHONE, now - 1000, LAST_YEAR),
    login(CURRENT_LOGIN, CHROME_PHONE, now - 3000),
  ];
};

const PHONE = "Android 폰 · Chrome";
const MAC = "Mac · Chrome";
const logoutOf = (name: string): HTMLElement =>
  screen.getByRole("button", { name: `${name} 로그아웃` });
const logoutGone = (name: string): Promise<void> =>
  waitFor(() => expect(screen.queryByRole("button", { name: `${name} 로그아웃` })).toBeNull());

const openLogins = async () => {
  const opened = await openApp("/settings/logins");
  await screen.findByText(m.logins_current());
  forgetSentRequests();
  return opened;
};

/** The question about a login, as it comes. */
const questionOf = (name: string): Promise<HTMLElement> =>
  screen.findByRole("alertdialog", { name: `‘${name}’ 로그아웃` });

const ended = (): ReadonlyArray<string> =>
  requestsSent().filter((request) => request.startsWith("DELETE "));

const logOut = async (user: Opened["user"], name: string) => {
  await user.click(logoutOf(name));
  await user.click(within(await questionOf(name)).getByRole("button", { name: m.logins_logout() }));
};

describe("the list", () => {
  test("account.logins-screen.01: the row under 접근 키 opens the logins: a name and two days each, this device first with its mark and no button", async () => {
    serverIs({ seed: threeLogins });
    const { user } = await openApp("/settings");
    await screen.findByRole("heading", { level: 1, name: m.settings_title() });
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links[links.indexOf(m.settings_tokens()) + 1]).toBe("로그인한 기기");
    await user.click(screen.getByRole("link", { name: "로그인한 기기" }));
    await screen.findByText("지금 이 기기");
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      `${PHONE}지금 이 기기마지막으로 쓴 날 ${TODAY}로그인한 날 ${TODAY}`,
      `${PHONE}마지막으로 쓴 날 ${TODAY}로그인한 날 ${year - 1}/2/24로그아웃`,
      `${MAC}마지막으로 쓴 날 ${TODAY}로그인한 날 ${TODAY}로그아웃`,
    ]);
  });

  test("account.logins-screen.02: what is not known is left out of the name, and a day of another year has its year", async () => {
    serverIs({
      seed: (state) => {
        state.account.logins = [
          login(CURRENT_LOGIN, CHROME_PHONE),
          login("app", IPHONE_APP, now - 1000, LAST_YEAR),
          login("linux", LINUX_CHROME, now - 2000),
          login("none", "", now - 3000),
        ];
      },
    });
    await openLogins();
    expect(
      screen.getAllByRole("button", { name: / 로그아웃$/ }).map((each) => each.ariaLabel),
    ).toEqual(["iPhone 로그아웃", "알 수 없는 기기 로그아웃", "알 수 없는 기기 로그아웃"]);
    expect(screen.getByText(`로그인한 날 ${year - 1}/2/24`)).toBeTruthy();
    expect(screen.getAllByText(`로그인한 날 ${TODAY}`)).toHaveLength(3);
  });

  test("account.logins-screen.03: a list that could not be read says so, and 다시 시도 reads it again", async () => {
    serverIs({ scenario: "error", seed: threeLogins });
    const { user } = await openApp("/settings/logins");
    await screen.findByText("로그인한 기기를 불러오지 못했어요");
    serverDoes("default");
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    await screen.findByText(m.logins_current());
    await waitFor(() => expect(screen.queryByText(m.logins_load_title())).toBeNull());
  });
});

describe("logging another one out", () => {
  test("account.logins-screen.04: 로그아웃 asks with the name and the two days; answered, the row's button waits and the row goes", async () => {
    serverIs({ seed: threeLogins });
    const { user } = await openLogins();
    await user.click(logoutOf(PHONE));
    const question = await questionOf(PHONE);
    expect(question.textContent).toContain(
      `마지막으로 쓴 날 ${TODAY}, 로그인한 날 ${year - 1}/2/24인 기기는 다시 로그인해야 쓸 수 있어요.`,
    );
    expect(within(question).getByRole("button", { name: "취소" })).toBeTruthy();
    expect(ended()).toEqual([]);
    serverTakesTime(300);
    await user.click(within(question).getByRole("button", { name: "로그아웃" }));
    await waitFor(() => expect(logoutOf(PHONE).getAttribute("aria-busy")).toBe("true"));
    await logoutGone(PHONE);
    expect(ended()).toEqual(["DELETE /v1/logins/phone"]);
    expect(logoutOf(MAC)).toBeTruthy();
    expect(mockState().account.logins.map((row) => row.id)).toEqual(["mac", CURRENT_LOGIN]);
  });

  test("account.logins-screen.05: 취소 sends nothing and leaves the row", async () => {
    serverIs({ seed: threeLogins });
    const { user } = await openLogins();
    await user.click(logoutOf(PHONE));
    await user.click(
      within(await questionOf(PHONE)).getByRole("button", { name: m.common_cancel() }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await settle();
    expect(ended()).toEqual([]);
    expect(isDisabled(logoutOf(PHONE))).toBe(false);
  });

  test("account.logins-screen.06: with no connection 로그아웃 is not pressed, the reason is under the list, and nothing goes by itself later", async () => {
    serverIs({ seed: threeLogins });
    const { user } = await openLogins();
    act(cutConnection);
    const reason =
      "연결이 없어서 지금은 다른 기기를 로그아웃할 수 없어요. 연결되면 다시 해 주세요.";
    const line = await screen.findByText(reason);
    expect(isDisabled(logoutOf(PHONE))).toBe(true);
    expect(
      screen.getByText(m.logins_current()).compareDocumentPosition(line) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await user.click(logoutOf(PHONE));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    act(restoreConnection);
    await waitFor(() => expect(screen.queryByText(reason)).toBeNull());
    await settle(800);
    expect(ended()).toEqual([]);
    expect(isDisabled(logoutOf(PHONE))).toBe(false);
  });

  test.each([
    [
      "the connection is cut",
      () => HttpResponse.error(),
      "연결이 끊겨 로그아웃됐는지 확인하지 못했어요. 목록에 남아 있으면 다시 눌러 주세요.",
    ],
    [
      "the server cannot do it",
      () => failure({ code: "STORE_FAILED", message: "the store failed" }),
      "로그아웃하지 못했어요. 다시 눌러 주세요.",
    ],
  ])(
    "account.logins-screen.07: when %s after the press the row stays and the reason is said",
    async (_, answer, words) => {
      serverIs({ seed: threeLogins });
      const { user } = await openLogins();
      serverUses(http.delete("*/v1/logins/:id", answer));
      await logOut(user, PHONE);
      expect((await screen.findByRole("alert")).textContent).toBe(words);
      await waitFor(() => expect(logoutOf(PHONE).getAttribute("aria-busy")).toBeNull());
      expect(isDisabled(logoutOf(PHONE))).toBe(false);
    },
  );

  test("account.logins-screen.08: a login that had ended already is told so, and the list is read again without it", async () => {
    serverIs({ seed: threeLogins });
    const { user } = await openLogins();
    mockState().account.logins = mockState().account.logins.filter((row) => row.id !== "phone");
    await logOut(user, PHONE);
    await screen.findByText("이미 로그아웃된 기기예요. 목록을 새로 읽었어요.");
    await logoutGone(PHONE);
    await waitFor(() => expect(requestsSent()).toContain("GET /v1/logins"));
    expect(logoutOf(MAC)).toBeTruthy();
  });

  test("account.logins-screen.09: two quick presses on the row and on the question end that login alone, and a press where the next row came only asks", async () => {
    serverIs({ seed: threeLogins });
    const { user } = await openLogins();
    /** Two presses with nothing drawn between them. */
    const twice = (target: HTMLElement): void =>
      act(() => {
        fireEvent.click(target);
        fireEvent.click(target);
      });
    twice(logoutOf(PHONE));
    const answer = within(await questionOf(PHONE)).getByRole("button", {
      name: m.logins_logout(),
    });
    twice(answer);
    // and once more as the question leaves
    fireEvent.click(answer);
    await logoutGone(PHONE);
    await user.click(logoutOf(MAC));
    await questionOf(MAC);
    await settle();
    expect(ended()).toEqual(["DELETE /v1/logins/phone"]);
    expect(mockState().account.logins.map((row) => row.id)).toContain("mac");
  });
});

describe("the notifications of another device that went with a login", () => {
  const LINE =
    "비 소식을 받던 다른 기기가 있으면 앱을 한 번 열어 주세요. 그래야 다시 알려 드릴 수 있어요.";

  test("account.logins-screen.10: the line comes once the row has gone, and stays until the screen is left", async () => {
    serverIs({
      seed: (state) => {
        threeLogins(state);
        state.weather.devices = [{ id: "psb_old", endpoint: "https://push.example.test/old" }];
      },
    });
    const { user } = await openLogins();
    await logOut(user, PHONE);
    const line = await screen.findByText(LINE);
    expect(screen.queryByRole("button", { name: `${PHONE} 로그아웃` })).toBeNull();
    expect(
      line.compareDocumentPosition(screen.getByText(m.logins_current())) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // the next logout drops none: the line is still true
    await logOut(user, MAC);
    await logoutGone(MAC);
    await settle(600);
    expect(screen.getByText(LINE)).toBeTruthy();
    await goTo("/settings");
    await goTo("/settings/logins");
    await screen.findByText(m.logins_current());
    await waitFor(() => expect(screen.queryByText(LINE)).toBeNull());
  });

  test("account.logins-screen.11: with none dropped the line does not come", async () => {
    serverIs({
      seed: (state) => {
        threeLogins(state);
        state.weather.devices = [
          { id: "psb_here", endpoint: "https://push.example.test/here", login: CURRENT_LOGIN },
          { id: "psb_phone", endpoint: "https://push.example.test/phone", login: "phone" },
        ];
      },
    });
    const { user } = await openLogins();
    await logOut(user, PHONE);
    await logoutGone(PHONE);
    await settle(600);
    expect(screen.queryByText(LINE)).toBeNull();
    expect(mockState().weather.devices.map((device) => device.id)).toEqual(["psb_here"]);
  });
});
