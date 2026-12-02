// @vitest-environment jsdom
/**
 * The form of one emotion shows the face it changes (C-10 of the design review of 2026.12.02-7): the face of the emotion
 * stands over its name, so what is being changed is seen and not only read in a field.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { device, openApp, screen, useApp } from "./support/dom.tsx";

useApp();

describe("record.emotions.19: the form of one emotion has its face", () => {
  test("record.emotions.19: the form of 여유로움 shows 여유로움's face over its name", async () => {
    device.viewport(390, 844);
    const { user } = await openApp("/moods");
    await user.click(
      await screen.findByRole("button", { name: m.record_emotion_edit({ name: "여유로움" }) }),
    );
    const field = await screen.findByRole("textbox", { name: m.record_name_label() });
    const form = field.closest("form");
    const face = form?.querySelector("img");
    expect(face?.getAttribute("src")).toMatch(/emotion-4/);
    // the face is before the name, in the order it is read
    expect(face?.compareDocumentPosition(field)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
