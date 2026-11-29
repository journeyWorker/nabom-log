import { m } from "~/shared/i18n/index.ts";
import type { Opened } from "./dom.tsx";
import { screen, waitFor } from "./dom.tsx";

type At = "today" | "mood" | "line" | "diary" | "card";

/** The steps of the look back that are drawn now (while one leaves, two are). */
const stepsDrawn = (): ReadonlySet<At> => {
  const found = new Set<At>();
  const region = (name: string) => screen.queryByRole("region", { name }) !== null;
  if (region(m.record_step_today())) found.add("today");
  if (region(m.record_step_mood())) found.add("mood");
  if (region(m.record_step_card())) found.add("card");
  if (screen.queryByRole("textbox", { name: m.record_line_label() }) !== null) found.add("line");
  if (screen.queryByRole("textbox", { name: m.record_diary_label() }) !== null) found.add("diary");
  return found;
};

/**
 * Goes through the look back that is open to `target`, by the buttons a person presses: `다음` from what was done, the
 * face of the card (to change it), `이 감정으로` from the emotion (the first face if none was chosen), `다음` from the line.
 */
export const toReviewStep = async (user: Opened["user"], target: At): Promise<void> => {
  for (let guard = 0; guard < 8; guard += 1) {
    await waitFor(() => {
      if (stepsDrawn().size === 0) throw new Error("no step is drawn yet");
    });
    const [at] = [...stepsDrawn()];
    if (at === undefined || stepsDrawn().has(target)) return;
    if (at === "card")
      await user.click(await screen.findByRole("button", { name: /감정 (고치기|고르기)$/ }));
    else if (at === "mood")
      await user.click(await screen.findByRole("button", { name: m.record_choose() }));
    else await user.click(await screen.findByRole("button", { name: m.record_next() }));
    await waitFor(() => {
      if (stepsDrawn().has(at)) throw new Error("the step has not left");
    });
  }
};
