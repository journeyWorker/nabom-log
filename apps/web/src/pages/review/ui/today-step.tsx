import { m } from "~/shared/i18n/index.ts";
import type { DaySticker } from "../model/use-day-stickers.ts";
import { StickerLine } from "./sticker-line.tsx";

/** The first step: what was stuck today, laid down one after another, before the emotion is chosen. */
export function TodayStep({ stickers }: { readonly stickers: ReadonlyArray<DaySticker> }) {
  return (
    <section
      aria-label={m.record_step_today()}
      className="flex flex-1 flex-col items-center justify-center gap-4 py-8"
    >
      <StickerLine stickers={stickers} size={44} lay />
      <p className="tabular text-label text-muted-foreground">
        {m.record_today_count({ count: stickers.length })}
      </p>
    </section>
  );
}
