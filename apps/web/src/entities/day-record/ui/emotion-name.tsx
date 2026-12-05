import { cn } from "~/shared/lib/classes/index.ts";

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
      {name === "그럭저럭괜찮음" ? (
        <>
          그럭저럭
          <wbr />
          괜찮음
        </>
      ) : (
        name
      )}
    </span>
  );
}
