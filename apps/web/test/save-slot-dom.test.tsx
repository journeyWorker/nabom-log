// @vitest-environment jsdom
/**
 * `저장` is for a change, and the change is the person's own: the button is not there until something was changed, it
 * comes when they type (D40: what a person does makes room, in 200ms, and what they did not do moves nothing), and it
 * leaves when the change is taken back. jsdom draws no layout, so what is proved here is the tree: no held place before,
 * the button in the form's foot after, the room it opens by (a motion that ends at `height: auto`) and gone again.
 * The positions on a real page are measured in the browser. A plan's own page has `저장` in a bar fixed at the foot,
 * enabled or not, and is held by `schedule.time-web.13`.
 */
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  mockState,
  openApp,
  screen,
  settle,
  useApp,
  waitFor,
  type Opened,
} from "./support/dom.tsx";

useApp();

/** The room the button comes in: the form's own last child. */
const slotIn = (form: Element): Element | null => form.querySelector("[data-slot=save-slot]");

/** Types into `field` and checks the button before, after and after the change is taken back. */
const comesWithTheChange = async (user: Opened["user"], field: HTMLElement): Promise<void> => {
  const form = field.closest("form");
  if (form === null) throw new Error("the field is in no form");
  // before: nothing is held, no hidden button, no empty room
  expect(slotIn(form)).toBeNull();
  expect(screen.queryByRole("button", { name: m.common_save(), hidden: true })).toBeNull();
  await user.type(field, "x");
  // after: the button is there in the room it opened, to be pressed and reached
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: m.common_save() })).not.toBeNull(),
  );
  const slot = slotIn(form);
  expect(slot).not.toBeNull();
  expect(slot?.hasAttribute("inert")).toBe(false);
  expect(slot?.getAttribute("aria-hidden")).toBeNull();
  expect(slot?.className).toContain("overflow-hidden");
  // the room opens and ends at its own height: the motion is 200ms of the height, not a jump
  await waitFor(() => expect((slot as HTMLElement).style.height).toBe("auto"));
  // and back: the change taken back takes the button away, and the room with it
  await user.type(field, "{Backspace}");
  await waitFor(() => expect(screen.queryByRole("button", { name: m.common_save() })).toBeNull());
  await waitFor(() => expect(slotIn(form)).toBeNull());
};

describe("app.design.38: 저장 comes with the change on the pages that change what is there", () => {
  test("app.design.38: a plan in 언젠가 shows it when something is changed", async () => {
    const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
    if (waiting === undefined) throw new Error("the plan the test changes is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    await comesWithTheChange(user, field);
  });

  test("app.design.38: a routine shows it when something is changed", async () => {
    const routine = mockState().routine.routines.find((each) => each.name === "스트레칭");
    if (routine === undefined) throw new Error("the routine the test changes is not in the seed");
    const { user } = await openApp(`/routines/${routine.id}`);
    const field = await screen.findByRole("textbox", { name: m.routine_name_label() });
    await comesWithTheChange(user, field);
  });

  test("app.design.38: an emotion shows it when something is changed", async () => {
    const { user } = await openApp("/moods");
    await user.click(
      await screen.findByRole("button", { name: m.record_emotion_edit({ name: "여유로움" }) }),
    );
    const field = await screen.findByRole("textbox", { name: m.record_name_label() });
    await comesWithTheChange(user, field);
  });
});

describe("app.design.38: 저장 is in view above the soft keyboard when it comes", () => {
  test("typing the first letter brings the button into view (the keyboard covers the foot of the form), and nothing moves before", async () => {
    const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
    if (waiting === undefined) throw new Error("the plan the test changes is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    const scrolled: Array<Element> = [];
    const spy = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      scrolled.push(this);
    });
    onTestFinished(() => spy.mockRestore());
    await user.click(field);
    expect(scrolled).toEqual([]);
    await user.type(field, "x");
    await waitFor(() => expect(scrolled.length).toBeGreaterThan(0));
    expect(spy).toHaveBeenCalledWith({ block: "nearest" });
  });
});

/** The forms that have the room (a plan's own page has a bar fixed at its foot instead: `schedule.time-web.13`), each opened on its first field. */
const FORMS: ReadonlyArray<
  readonly [string, () => Promise<{ user: Opened["user"]; field: HTMLElement }>]
> = [
  [
    "a plan in 언젠가",
    async () => {
      const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
      if (waiting === undefined) throw new Error("the plan the test changes is not in the seed");
      const { user } = await openApp(`/someday/${waiting.id}`);
      return { user, field: await screen.findByRole("textbox", { name: m.day_title_label() }) };
    },
  ],
  [
    "a routine",
    async () => {
      const routine = mockState().routine.routines.find((each) => each.name === "스트레칭");
      if (routine === undefined) throw new Error("the routine the test changes is not in the seed");
      const { user } = await openApp(`/routines/${routine.id}`);
      return { user, field: await screen.findByRole("textbox", { name: m.routine_name_label() }) };
    },
  ],
  [
    "an emotion",
    async () => {
      const { user } = await openApp("/moods");
      await user.click(
        await screen.findByRole("button", { name: m.record_emotion_edit({ name: "여유로움" }) }),
      );
      return { user, field: await screen.findByRole("textbox", { name: m.record_name_label() }) };
    },
  ],
];

describe("app.design.41: the gap before 저장 opens with the button, inside the room, and the button is brought into view once, after the room is open", () => {
  for (const [name, open] of FORMS) {
    test(`app.design.41: ${name}: with nothing changed there is no room (so no gap) in the form; with a change the room cancels the form's gap and holds it inside`, async () => {
      const { user, field } = await open();
      const form = field.closest("form") as HTMLFormElement;
      // nothing changed: nothing of the slot is a child of the form, so the form's gap has no child to be put before
      expect(slotIn(form)).toBeNull();
      await user.type(field, "x");
      await waitFor(() => expect(slotIn(form)).not.toBeNull());
      const slot = slotIn(form) as HTMLElement;
      const gap = /(?:^|\s)gap-(\d+)(?:\s|$)/.exec(form.className)?.[1];
      expect(gap, `the form has a gap: ${form.className}`).toBeDefined();
      // the slot's top margin takes the form's gap back, and the same length is inside the height that opens
      expect(slot.className).toContain(`-mt-${gap}`);
      expect(slot.firstElementChild?.className).toContain(`pt-${gap}`);
    });
  }

  test("app.design.41: the button is scrolled into view once, when the room has opened, and not again 350ms later", async () => {
    const plan = FORMS.find(([name]) => name === "a plan in 언젠가");
    if (plan === undefined) throw new Error("the forms have no plan of 언젠가");
    const { user, field } = await plan[1]();
    const scrolled: Array<Element> = [];
    const spy = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      scrolled.push(this);
    });
    onTestFinished(() => spy.mockRestore());
    await user.click(field);
    await user.type(field, "x");
    const form = field.closest("form") as HTMLFormElement;
    // the room is open to its whole height before the page is scrolled to it: measured at nothing, it would be in view
    await waitFor(() => expect((slotIn(form) as HTMLElement).style.height).toBe("auto"));
    await waitFor(() => expect(scrolled.length).toBe(1));
    expect(scrolled[0]?.getAttribute("data-slot")).toBe("save-slot");
    await settle(600);
    expect(scrolled, "the page is scrolled to the button once").toHaveLength(1);
  });
});
