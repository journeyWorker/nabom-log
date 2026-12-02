// @vitest-environment jsdom
/**
 * The device's copy of the reads, and a device whose clock is behind the one it read with (QA 2026.12.02-2, P1-2: with
 * the phone's clock five minutes or an hour back, a to-do put on a day, one thrown away and a plan deleted were back
 * where they were once the app was opened again, though the server had them right). The copy is ordered by how far the
 * person's journal had reached when each read was made, and a read brought back from it is never fresher than now:
 * whatever the clocks say, one the journal went past is asked again.
 */
import { afterEach, expect, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  cutConnection,
  device,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  untilReadsHaveLanded,
  untilSettled,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";
import { daysOpenAsTimetable, plan, scenario, today } from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

afterEach(() => {
  vi.restoreAllMocks();
});

const SHOES = "새 운동화 알아보기";

/** The device's clock is an hour behind what it was when the copy was made, and goes on from there (as `settling-clock-dom`). */
const clockGoesBackAnHour = (): void => {
  const back = Date.now() - 3_600_000;
  const from = performance.now();
  vi.spyOn(Date, "now").mockImplementation(() => back + Math.round(performance.now() - from));
};

/** The to-do of 언젠가 on the list: its `날짜에 놓기` button, or none. */
const onSomeday = (): HTMLElement | null =>
  screen.queryByRole("button", { name: m.someday_place({ title: SHOES }) });

/** 언젠가 holds the to-do, seen at 390px with a connection; the device's copy holds it, and the app is opened again. */
const seenOnSomeday = async () => {
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [
        { ...plan(today, SHOES, { category: "todo" }), placement: { kind: "someday" } },
      ] as never;
    },
  });
  device.viewport(390, 844);
  await openApp("/someday");
  await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) });
  await waitUntilSaved(SHOES);
  const opened = await openApp("/someday");
  await screen.findByRole("button", { name: m.someday_place({ title: SHOES }) });
  await untilReadsHaveLanded();
  return opened;
};

scenario(
  "schedule.list-order.42",
  "기기 시계가 한 시간 늦은 동안 언젠가의 할 일을 버린 뒤 앱을 다시 열면 언젠가에 없고 연결 없이 열어도 같다",
  async () => {
    await seenOnSomeday();
    const id = mockState().items.find((each) => each.title === SHOES)?.id;
    clockGoesBackAnHour();
    const { user } = await openApp(`/someday/${id}`);
    await user.click(await screen.findByRole("button", { name: m.someday_discard() }));
    const ask = await screen.findByRole("alertdialog");
    await user.click(within(ask).getByRole("button", { name: m.someday_discard() }));
    await untilSettled();
    expect(mockState().items.some((each) => each.title === SHOES)).toBe(false);

    // opened again with a connection: 언젠가 is as the server has it
    await openApp("/someday");
    await untilReadsHaveLanded();
    await settle(400);
    expect(onSomeday()).toBeNull();

    // and with none: the device's copy kept the reads made after the write
    cutConnection();
    await openApp("/someday");
    await settle(400);
    expect(onSomeday()).toBeNull();
  },
);

scenario(
  "schedule.list-order.43",
  "기기 시계가 늦은 채 다시 연 앱은 기기에 남은 읽기를 서버에 다시 물어 그사이 서버에서 바뀐 것이 보인다",
  async () => {
    await seenOnSomeday();
    clockGoesBackAnHour();
    // the to-do is thrown away on another device meanwhile: a write, so the server's journal goes one further
    const state = mockState();
    state.items = state.items.filter((each) => each.title !== SHOES);
    state.head += 1;

    await openApp("/someday");
    await waitFor(() => expect(onSomeday()).toBeNull(), { timeout: 4000 });
  },
);
