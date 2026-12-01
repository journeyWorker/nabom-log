// @vitest-environment jsdom
/**
 * The moods of a month on the growth tab: an emotion the person added after this device read the list is named from a new
 * read of the list, and is never drawn as a bare circle with only its days.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { emotionsList, queryKeyOf } from "~/shared/api/index.ts";
import { EMOTIONS_INPUT } from "~/entities/day-record/model/queries.ts";
import { addDays, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { openApp, screen, settle, useApp, waitFor, within } from "./support/dom.tsx";

useApp();

describe("insight.growth.12: the moods of a month name the emotions the person added", () => {
  test("insight.growth.12: with the list read before 산책 was added, the card is held, the list is read again, and 산책 has its emoji and its name", async () => {
    // the seed's 산책 is five days back: the month that holds it, which is not this month in the first days of one
    await openApp(`/growth?m=${monthOf(addDays(todayOf(), -5))}`);
    const card = async (): Promise<HTMLElement> =>
      (await screen.findByRole("heading", { name: m.growth_card_moods() })).closest(
        "section",
      ) as HTMLElement;
    await waitFor(async () => expect(within(await card()).getByText("산책")).toBeDefined());
    // the device's copy of the list is the one before the emotion was added
    const { queryClient } = await import("~/app/query-client.ts");
    queryClient.setQueryData(
      queryKeyOf(emotionsList, EMOTIONS_INPUT),
      (page: { items: ReadonlyArray<{ face?: string }> } | undefined) =>
        page === undefined
          ? page
          : { ...page, items: page.items.filter((emotion) => emotion.face === "builtin") },
    );
    // never a day count with no name beside it
    const nameless = (): number =>
      [...document.querySelectorAll("section li")].filter(
        (item) =>
          /^\d+일$/.test(item.textContent ?? "") || (item.textContent ?? "").startsWith("1일"),
      ).length;
    expect(nameless()).toBe(0);
    await settle(400);
    await waitFor(async () => expect(within(await card()).getByText("산책")).toBeDefined());
    expect(within(await card()).getByRole("img", { name: "산책" }).textContent).toBe("🚶");
    expect(nameless()).toBe(0);
  });
});
