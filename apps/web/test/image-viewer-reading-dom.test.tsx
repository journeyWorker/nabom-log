// @vitest-environment jsdom
/**
 * What a reader hears of the large view of photos (QA P3-3 of the 2026.12.01-1 release): the layer is named once, and
 * where the photo is is said as one sentence, not as the counter that is seen and the sentence together
 * (`1 / 33장 중 1번째`).
 */
import "./support/dom-env.ts";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { photoViewerLabels } from "~/entities/day-record/ui/photo-diary/photo-viewer.tsx";
import { m } from "~/shared/i18n/index.ts";
import { ImageViewer } from "~/shared/ui/index.ts";

afterEach(cleanup);

function Three() {
  const [index, setIndex] = useState(0);
  return (
    <ImageViewer
      open
      count={3}
      index={index}
      onIndexChange={setIndex}
      onClose={() => undefined}
      labels={photoViewerLabels()}
      renderImage={(at) => <span>{`photo ${at}`}</span>}
      renderThumb={(at) => <span>{`thumb ${at}`}</span>}
    />
  );
}

/** The words of `root` a reader can reach: every text that is not inside something hidden from it. */
const heard = (root: HTMLElement): string => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const words: Array<string> = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode())
    if (node.parentElement?.closest("[aria-hidden=true]") === null)
      words.push(node.textContent ?? "");
  return words.join("");
};

describe("the large view of three photos as a reader hears it", () => {
  test("the layer is named 사진 alone, and the place of the photo is one sentence in the live region, changed as it moves", async () => {
    const user = userEvent.setup();
    render(<Three />);
    const viewer = await screen.findByRole("dialog");
    expect(screen.getByRole("dialog", { name: m.record_photo_viewer() })).toBe(viewer);
    const live = viewer.querySelectorAll("[aria-live]");
    expect(live).toHaveLength(1);
    expect(live[0]?.textContent).toBe(m.record_photo_position({ n: 1, total: 3 }));
    // the counter that is seen is not heard: the sentence is the only way the place is said
    expect(heard(viewer)).not.toContain("1 / 3");
    expect(heard(viewer).split(m.record_photo_position({ n: 1, total: 3 }))).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: m.record_photo_next() }));
    expect(live[0]?.textContent).toBe(m.record_photo_position({ n: 2, total: 3 }));
  });
});
