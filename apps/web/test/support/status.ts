/**
 * The status slot of a head as a person uses it: a button in the head that is named by what is true now, and that
 * opens a sheet with a line for each status. `scope` is the screen the head is of (the day's layer, a page): the shell's
 * slot behind it is another slot.
 */
import type { UserEvent } from "@testing-library/user-event";
import { m } from "~/shared/i18n/index.ts";
import { screen, waitFor, within } from "./dom.tsx";

/** The words of a status as the slot says them (its accessible name): the lines in the order of their weight. */
export const said = (...lines: ReadonlyArray<string>): string => lines.join(" · ");

/** The slot's place in the head: there whether it says something or not. */
export const slotPlace = (scope: HTMLElement = document.body): HTMLElement => {
  const place = scope.querySelector<HTMLElement>("[data-slot=status-slot]");
  if (place === null) throw new Error("the head has no place for the status");
  return place;
};

/** The slot's button, once it says `name` (a string is the whole sentence, a pattern a part of it). */
export const slotButton = (
  name: string | RegExp,
  scope: HTMLElement = document.body,
): Promise<HTMLElement> =>
  waitFor(
    () => {
      // the slots a reader can reach (a layer hides the head behind it): one of them says it
      const button = within(scope)
        .queryAllByRole("button", { name })
        .find((each) => each.closest("[data-slot=status-slot]") !== null);
      if (button === undefined) throw new Error(`the status slot does not say ${String(name)}`);
      return button;
    },
    { timeout: 8000 },
  );

/** Presses the slot and returns the sheet it opens. */
export const openStatus = async (
  user: UserEvent,
  name: string | RegExp,
  scope: HTMLElement = document.body,
): Promise<HTMLElement> => {
  await user.click(await slotButton(name, scope));
  return screen.findByRole("dialog", { name: m.sync_status_title() });
};

/** No head in `scope` has a status to say: the places are there and hold no button. */
export const slotIsEmpty = (scope: HTMLElement = document.body): void => {
  slotPlace(scope);
  const said = [...scope.querySelectorAll("[data-slot=status-slot] button")];
  if (said.length > 0)
    throw new Error(
      `the status slot says ${said.map((b) => b.getAttribute("aria-label")).join(", ")}`,
    );
};

/** Nothing on the screen says that there are records waiting or refused: not in its words and not in the name of any control. */
export const nothingSaidOfRecords = (): void => {
  const pattern = /올리지 못한 기록|반영하지 못한 기록/;
  if (pattern.test(document.body.textContent ?? ""))
    throw new Error("the screen says something of the records");
  for (const named of document.querySelectorAll("[aria-label]"))
    if (pattern.test(named.getAttribute("aria-label") ?? ""))
      throw new Error("a control is named for the records");
};

const literally = (text: string): RegExp => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

/** Presses the slot that says `sentence` (among others), then the line of the sheet that says it: the way to the list of records. */
export const goToList = async (user: UserEvent, sentence: string): Promise<void> => {
  const sheet = await openStatus(user, literally(sentence));
  await user.click(within(sheet).getByRole("link", { name: literally(sentence) }));
};
