import { PASSED_LINE_PX } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Pressable } from "~/shared/ui/index.ts";

/**
 * What the band says once it has gone by over the top of the day's scroll: one line that stays there (`sticky`) with how
 * much is done in it, drawn as the button it is (the ink of the text, a surface, and the word `보기` at its end (it takes the person to the band: it expands nothing): a
 * chevron is for the month and the week only, D44), and takes the scroll back to the band when it is pressed. It stands
 * over the axis and takes no room of its own, so the day does not move when it comes or goes.
 */
export function PassedLine({
  text,
  onPress,
}: {
  readonly text: string;
  readonly onPress: () => void;
}) {
  return (
    <div data-slot="passed-line" className="sticky top-0 z-30 h-0">
      <Pressable
        onClick={onPress}
        style={{ height: PASSED_LINE_PX }}
        className="tabular flex w-full items-center justify-between gap-3 rounded-none border-b border-border bg-tile px-page text-left text-label font-medium text-foreground active:bg-tile-pressed"
      >
        <span className="min-w-0 truncate">{text}</span>{" "}
        <span className="shrink-0 font-bold">{m.day_fold_expand()}</span>
      </Pressable>
    </div>
  );
}
