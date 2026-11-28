// @vitest-environment jsdom
import type { RoutineState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { openApp, screen, serverIs, settle, useApp } from "./support/dom.tsx";

useApp();

const today = todayOf();
const dayPage = `/day/${today}`;

describe("onboarding.empty F4: 루틴 추가 on the day's page", () => {
  test("onboarding.empty.F4: an account with no routine has 루틴 추가 under the routine section", async () => {
    serverIs({ empty: true });
    await openApp(dayPage);
    await screen.findByRole("button", { name: m.routine_add() });
  });

  test("onboarding.empty.F4: once a routine exists the line is gone, and 루틴 관리 is the way to the next one", async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.routine.routines.push({
          id: newId("rtn"),
          name: "운동",
          color: "green",
          order: 1,
          createdOn: addDays(today, -10),
          dayRules: [{ from: addDays(today, -10), days: [0, 1, 2, 3, 4, 5, 6] }],
        } as RoutineState);
      },
    });
    await openApp(dayPage);
    await screen.findByRole("button", { name: m.routine_row_open({ name: "운동" }) });
    await settle(300);
    expect(screen.queryByRole("button", { name: m.routine_add() })).toBeNull();
    expect(screen.getByRole("button", { name: m.routine_manage() })).toBeTruthy();
  });
});
