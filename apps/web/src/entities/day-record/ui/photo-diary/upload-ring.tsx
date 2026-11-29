import { m } from "~/shared/i18n/index.ts";
import { Spinner } from "~/shared/ui/index.ts";

const RADIUS = 10;
const LENGTH = 2 * Math.PI * RADIUS;

/**
 * What a photo that has not gone up yet shows on its tile: a turning mark while it waits its turn, and once it is being
 * sent a ring that fills as the file goes (`progress`, 0 to 1), which a reader is told as a percent.
 */
export function UploadRing({ progress }: { readonly progress: number | undefined }) {
  if (progress === undefined)
    return <Spinner aria-label={m.record_photo_uploading()} className="size-6 text-foreground" />;
  const percent = Math.round(progress * 100);
  return (
    <svg
      role="progressbar"
      aria-label={m.record_photo_percent({ percent })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      viewBox="0 0 24 24"
      className="size-7 -rotate-90"
    >
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        fill="none"
        strokeWidth="3"
        className="stroke-muted-foreground/40"
      />
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={LENGTH}
        strokeDashoffset={LENGTH * (1 - progress)}
        className="stroke-foreground"
      />
    </svg>
  );
}
