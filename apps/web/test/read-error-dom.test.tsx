// @vitest-environment jsdom
/**
 * A screen with nothing to show for want of a connection says that it comes here by itself, and it does: every screen that
 * says so (`ReadError`) reads again when the connection is back, with nothing pressed. One the server did not answer for
 * promises nothing.
 */
import { describe, expect, test } from "vite-plus/test";
import { personalKey } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  cutConnection,
  goTo,
  mockState,
  openApp,
  pageOfPlan,
  restoreConnection,
  screen,
  serverDoes,
  serverIs,
  serverLosesEachReadFirst,
  serverTakesTime,
  untilReadsHaveLanded,
  useApp,
  waitFor,
} from "./support/dom.tsx";

useApp();

const routineId = (): string => {
  const [routine] = mockState().routine.routines;
  if (routine === undefined) throw new Error("the seed has no routine");
  return routine.id;
};

const somedayId = (): string => {
  const item = mockState().items.find((each) => each.placement.kind === "someday");
  if (item === undefined) throw new Error("the seed has nothing in 언젠가");
  return item.id;
};

/** The device is on an export or a file's preview from before: its screen asks the server for it. */
const onOne = (kind: "export" | "import"): string => {
  localStorage.setItem(personalKey(kind, "usr_seed001"), "kept_one");
  return `/settings/${kind}`;
};

/** A screen that says it: what it says was not read, and its button. */
interface Unread {
  readonly name: string;
  readonly path: () => string;
  readonly title: () => string;
  readonly again: () => string;
}

const unread = { title: m.errors_load_title, again: m.common_retry };
const SCREENS: ReadonlyArray<Unread> = [
  { ...unread, name: "the licences", path: () => "/settings/licenses" },
  { ...unread, name: "the routines", path: () => "/routines" },
  { ...unread, name: "a routine", path: () => `/routines/${routineId()}` },
  { ...unread, name: "the rest of routines", path: () => "/routines/rest" },
  { ...unread, name: "the emotions", path: () => "/moods" },
  {
    ...unread,
    name: "the reports sent",
    path: () => "/feedback-sent",
    title: m.feedback_state_load_title,
  },
  { ...unread, name: "the invites", path: () => "/invites" },
  { ...unread, name: "a day", path: () => "/day/2020-01-01", again: m.day_reload },
  { ...unread, name: "a plan of a day", path: () => pageOfPlan() },
  {
    ...unread,
    name: "a to-do with no day",
    path: () => `/someday/${somedayId()}`,
    title: m.someday_load_title,
  },
  { ...unread, name: "the growth", path: () => "/growth", title: m.growth_card_load_title },
  { ...unread, name: "the album", path: () => "/album", title: m.growth_moments_load_title },
  { ...unread, name: "the calendar", path: () => "/calendar", title: m.calendar_load_title },
  {
    ...unread,
    name: "the access keys",
    path: () => "/settings/tokens",
    title: m.tokens_load_title,
  },
  { ...unread, name: "the logins", path: () => "/settings/logins", title: m.logins_load_title },
  {
    ...unread,
    name: "the export",
    path: () => onOne("export"),
    title: m.backup_export_load_title,
  },
  {
    ...unread,
    name: "the import",
    path: () => onOne("import"),
    title: m.backup_import_load_title,
  },
];

describe("app.licenses.10: a screen that could not be read says what happens next", () => {
  test.each(SCREENS)(
    "app.licenses.10: $name comes by itself when the connection is back, as it says",
    async ({ path, title, again }) => {
      serverIs({ scenario: "operator" });
      await openApp("/settings/day-start");
      await untilReadsHaveLanded();
      cutConnection();
      await goTo(path());
      // the screen a page stands over could not be read either, and is drawn under it
      expect((await screen.findAllByText(title())).length).toBeGreaterThan(0);
      expect(screen.getAllByText(m.errors_load_detail()).length).toBeGreaterThan(0);
      expect(screen.getAllByRole("button", { name: again() }).length).toBeGreaterThan(0);

      restoreConnection();
      await waitFor(() => expect(screen.queryAllByText(title())).toEqual([]), { timeout: 4000 });
      await untilReadsHaveLanded();
      expect(screen.queryAllByText(title())).toEqual([]);
      expect(screen.queryAllByText(m.errors_load_detail())).toEqual([]);
    },
  );

  test("app.licenses.10: the line stands while the first reads after the connection is back fail too", async () => {
    await openApp("/settings/day-start");
    await untilReadsHaveLanded();
    cutConnection();
    await goTo("/routines");
    await screen.findByText(m.errors_load_detail());

    /* the title and the line, each time what is drawn changes */
    const drawn: Array<readonly [title: boolean, line: boolean]> = [];
    const watch = new MutationObserver(() => {
      drawn.push([
        screen.queryByText(m.errors_load_title()) !== null,
        screen.queryByText(m.errors_load_detail()) !== null,
      ]);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    const lost = serverLosesEachReadFirst(1);
    // long enough that the wait of each read is drawn, and the error drawn anew after it
    serverTakesTime(600);
    const gone = () => expect(screen.queryByText(m.errors_load_title())).toBeNull();
    restoreConnection();
    await waitFor(gone, { timeout: 4000 });
    await screen.findByText(m.errors_load_title(), undefined, { timeout: 4000 });
    expect(lost.failed()).toBeGreaterThan(0);
    await waitFor(gone, { timeout: 6000 });
    watch.disconnect();
    expect(drawn.filter(([title, line]) => title && !line)).toEqual([]);
  });

  test("app.licenses.10: a list the server did not answer for has the button and no promise", async () => {
    await openApp("/settings");
    await untilReadsHaveLanded();
    serverDoes("error");
    await goTo("/settings/licenses");
    expect(
      await screen.findByText(m.errors_load_title(), undefined, { timeout: 4000 }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: m.common_retry() })).toBeTruthy();
    expect(screen.queryByText(m.errors_load_detail())).toBeNull();
  });
});
