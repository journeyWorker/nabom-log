import type { Entry } from "~/entities/plan-item/index.ts";
import { IconSnow, IconUmbrella } from "~/shared/ui/art/index.ts";
import { cautionWords, newsWords, useBlockWeather } from "../model/block-weather.ts";

const SEPARATED = "before:content-['_·_']";

/**
 * What the block of an outdoor plan says of the weather, at the end of its time line: the umbrella and `비 소식` while rain
 * or snow is expected for it (they stay when its line was left where it is), and `체감 34°` or `자외선 높음` in small words.
 * It is words in the line the block's time is read from, so a reader hears them with it.
 */
export function BlockWeather({ entry }: { readonly entry: Entry }) {
  const { news, caution } = useBlockWeather(entry);
  return (
    <>
      {news !== undefined && (
        <span className={`inline-flex shrink-0 items-center gap-0.5 ${SEPARATED}`}>
          {news === "snow" ? (
            <IconSnow size={12} className="shrink-0" />
          ) : (
            <IconUmbrella size={12} className="shrink-0" />
          )}
          {newsWords(news)}
        </span>
      )}
      {caution !== undefined && (
        <span className={`shrink-0 ${SEPARATED}`}>{cautionWords(caution)}</span>
      )}
    </>
  );
}
