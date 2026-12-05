import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { cn } from "~/shared/lib/classes/index.ts";

const SOSO_NAME = DEFAULT_EMOTIONS.find(
  (emotion) => emotion.id === "emo_00000000-0000-7000-8000-000000000016",
)?.name;
/** 그럭저럭 / 괜찮음 */
const SOSO_WORD_BOUNDARY = 4;

/** A visual break opportunity leaves the stored name and its text unchanged. */
export function EmotionName({
  name,
  className,
}: {
  readonly name: string;
  readonly className?: string;
}) {
  return (
    <span className={cn("break-keep wrap-break-word", className)}>
      {name === SOSO_NAME ? (
        <>
          {name.slice(0, SOSO_WORD_BOUNDARY)}
          <wbr />
          {name.slice(SOSO_WORD_BOUNDARY)}
        </>
      ) : (
        name
      )}
    </span>
  );
}
