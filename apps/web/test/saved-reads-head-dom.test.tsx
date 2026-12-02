// @vitest-environment jsdom
/**
 * The device's copy of the reads is ordered by how far the person's journal had reached when the server made each read,
 * which the answer of every read says (code review 2026.12.02-4, arch-024-01 and arch-024-03). Until it did, a read was
 * stamped with what its window had heard from its own writes: a window that only reads, or one that had not heard of
 * a write another window or device made, put the same or a smaller number on a newer read, and the device's copy kept
 * the older one. And a read brought back from the copy was asked again at every open, whether the journal had gone on
 * or not.
 */
import { m } from "~/shared/i18n/index.ts";
import { expect, vi } from "vite-plus/test";
import {
  cutConnection,
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  settle,
  theDay,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";
import { plan, scenario, today } from "./support/day-world.ts";
import { completePlan, todayCell } from "./support/flows.tsx";

useApp();

const TITLE = "방 정리";
const ADDED = "택배 찾기";
const DAY = `/day/${today}`;

/** The day and the month seen with a connection, kept by the device, and the app closed. */
const seenOnce = async (): Promise<void> => {
  const { user } = await openApp(DAY);
  await within(await theDay()).findByText(TITLE);
  await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
  await todayCell();
  await waitUntilSaved(TITLE);
  await openApp(DAY);
  await within(await theDay()).findByText(TITLE);
  await untilReadsHaveLanded();
};

/** Another device checks the plan off: the server's journal goes one further, as every write moves it. */
const checkedElsewhere = (): void => {
  const state = mockState();
  state.items = state.items.map((each) =>
    each.title === TITLE ? { ...each, outcome: "done", doneOn: today } : each,
  ) as never;
  state.head += 1;
};

/** Another device adds a plan to the day. */
const addedElsewhere = (): void => {
  const state = mockState();
  state.items = [...state.items, plan(today, ADDED)] as never;
  state.head += 1;
};

/**
 * A window of the device that is open while the test opens the app (a tab left behind): it brings the copy back as it
 * was and draws nothing. `rereadPlans` asks the plans of the reads it holds again, through its own client, as its screen
 * would.
 */
const windowLeftBehind = async () => {
  vi.resetModules();
  // dynamic on purpose: a window is a graph of modules of its own, which a static import cannot make
  const { startDevice } = await import("~/app/start-device.ts");
  const { queryClient } = await import("~/app/query-client.ts");
  const { callAll, planItemsList } = await import("~/shared/api/index.ts");
  await startDevice();
  const plans = () =>
    queryClient
      .getQueryCache()
      .findAll({ queryKey: [planItemsList.name] })
      .filter((query) => query.queryKey.length === 3 && query.state.data !== undefined);
  return {
    rereadPlans: async (): Promise<void> => {
      for (const query of plans()) {
        const [, conditions, paging] = query.queryKey as [string, object, object];
        await queryClient.fetchQuery({
          queryKey: query.queryKey,
          queryFn: ({ signal }) => callAll(planItemsList, { ...conditions, ...paging }, signal),
          staleTime: 0,
        });
      }
    },
    /** It saves every read it holds as they are (a read lands in it, and it keeps them all). */
    savesWhatItHolds: async (): Promise<void> => {
      for (const query of queryClient.getQueryCache().findAll())
        queryClient.setQueryData(query.queryKey, query.state.data, {
          updatedAt: query.state.dataUpdatedAt + 1,
        });
      // its own second before a save, and the save
      await settle(1500);
    },
  };
};

/** The app opened with no connection: the day as the device's copy has it. */
const dayOffline = async (): Promise<HTMLElement> => {
  cutConnection();
  await openApp(DAY);
  return theDay();
};

scenario(
  "schedule.list-order.61",
  "읽기만 하는 두 창 중 한 창이 다른 기기의 쓰기 뒤에 다시 읽어 남긴 날은 그 전에 읽은 창이 나중에 저장해도 덮이지 않고 연결 없이 연 앱에 그 쓰기가 보인다",
  async () => {
    await seenOnce();
    const behind = await windowLeftBehind();
    checkedElsewhere();
    // this window reads the day again: the server has the check, and so does the read
    await openApp(DAY);
    expect(
      await within(await theDay()).findByLabelText(m.day_row_done({ title: TITLE })),
    ).toBeTruthy();
    await waitUntilSaved('"done"');
    // the window left behind saves its own read of before, which was made at the same point of the journal it has heard
    await behind.savesWhatItHolds();
    const day = await dayOffline();
    expect(await within(day).findByLabelText(m.day_row_done({ title: TITLE }))).toBeTruthy();
  },
);

scenario(
  "schedule.list-order.62",
  "쓰기를 한 창이 남긴 날보다 다른 기기의 쓰기 뒤에 다른 창이 다시 읽은 날이 기기에 남아 연결 없이 연 앱에 두 쓰기가 모두 보인다",
  async () => {
    await seenOnce();
    // a window opened before this one's write: it has heard nothing of it
    const behind = await windowLeftBehind();
    const { user } = await openApp(DAY);
    await completePlan(user, TITLE);
    await waitUntilSaved('"done"');
    // another device adds a plan; the window left behind reads the day again and has both, and saves it
    addedElsewhere();
    await behind.rereadPlans();
    await behind.savesWhatItHolds();
    const day = await dayOffline();
    expect(await within(day).findByText(ADDED)).toBeTruthy();
    expect(within(day).getByLabelText(m.day_row_done({ title: TITLE }))).toBeTruthy();
  },
);

scenario(
  "schedule.list-order.63",
  "연결 없이 연 앱은 연결이 돌아오면 그사이 다른 기기의 쓰기로 뒤처진 일정 읽기만 다시 묻고 공휴일과 프로필은 다시 묻지 않는다",
  async () => {
    await seenOnce();
    await waitUntilSaved(TITLE);
    checkedElsewhere();
    const day = await dayOffline();
    expect(await within(day).findByLabelText(m.day_row_open({ title: TITLE }))).toBeTruthy();
    forgetSentRequests();
    restoreConnection();
    await waitFor(
      async () =>
        expect(
          within(await theDay()).getByLabelText(m.day_row_done({ title: TITLE })),
        ).toBeTruthy(),
      { timeout: 4000 },
    );
    await untilReadsHaveLanded();
    expect(requestsSent()).toContain("GET /v1/whoami");
    expect(requestsSent().filter((each) => / \/v1\/(holidays|profile)/.test(each))).toEqual([]);
  },
);

scenario(
  "schedule.list-order.64",
  "방금 본 앱을 다시 열면 그사이 저널이 그대로일 때 남은 읽기를 다시 묻지 않고 누가 로그인했는지만 묻고, 다른 기기가 쓴 뒤에 열면 일정 읽기만 다시 묻는다",
  async () => {
    await seenOnce();
    await waitUntilSaved(TITLE);
    forgetSentRequests();
    await openApp(DAY);
    await within(await theDay()).findByText(TITLE);
    await untilReadsHaveLanded();
    expect(requestsSent()).toContain("GET /v1/whoami");
    expect(
      requestsSent().filter((each) => / \/v1\/(plan-items|holidays|profile)/.test(each)),
    ).toEqual([]);

    addedElsewhere();
    await waitUntilSaved(TITLE);
    forgetSentRequests();
    await openApp(DAY);
    expect(await within(await theDay()).findByText(ADDED)).toBeTruthy();
    await untilReadsHaveLanded();
    expect(requestsSent().some((each) => / \/v1\/plan-items/.test(each))).toBe(true);
    expect(requestsSent().filter((each) => / \/v1\/(holidays|profile)/.test(each))).toEqual([]);
  },
);
