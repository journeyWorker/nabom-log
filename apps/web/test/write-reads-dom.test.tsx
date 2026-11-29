// @vitest-environment jsdom
/**
 * A write the server applied makes the app read again only what the write can change (arch-08): one sticker on the day's
 * page is one write and a few reads of plans and stickers, not a read of everything the app holds (who is signed in, the
 * holidays, the weather, the photos, the days of the month).
 */
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  forgetSentRequests,
  openApp,
  requestsSent,
  settle,
  theDay,
  untilSettled,
  useApp,
  within,
} from "./support/dom.tsx";
import { scenario } from "./support/day-world.ts";
import { todayOf } from "~/shared/lib/dates.ts";

useApp();

const UNRELATED =
  /\/v1\/(whoami|holidays|weather|weather-days|photos|days|emotions|insights|rest-periods|profiles)/;

scenario(
  "app.reads.01",
  "스티커 하나를 붙이면 쓰기 한 번과 그것이 바꾸는 읽기만 다시 하고 나머지는 다시 읽지 않는다",
  async () => {
    const { user } = await openApp(`/day/${todayOf()}`);
    const day = await theDay();
    const open = await within(day).findByLabelText(m.day_row_open({ title: "방 정리" }));
    await settle(300);
    forgetSentRequests();
    await user.click(open);
    await untilSettled();
    await settle(600);
    const sent = requestsSent();
    expect(
      sent.filter((line) => line.startsWith("POST")),
      sent.join("\n"),
    ).toHaveLength(1);
    expect(
      sent.filter((line) => UNRELATED.test(line)),
      sent.join("\n"),
    ).toEqual([]);
    expect(sent.length, sent.join("\n")).toBeLessThanOrEqual(8);
  },
);
