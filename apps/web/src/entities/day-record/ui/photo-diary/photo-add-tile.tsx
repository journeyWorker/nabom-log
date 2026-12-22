import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { FilePick, Pressable, Spinner } from "~/shared/ui/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import type { AddPhotos } from "../../model/use-add-photos.ts";

/** The native file chooser at the end of the grid, also in the tighter spaces beside a day's photos. */
export function PhotoAddTile({
  onPick,
  onPress,
  pickerRef,
  pending,
  compact = false,
  dateLabel,
}: {
  readonly onPick: AddPhotos["pick"];
  readonly onPress: AddPhotos["choose"];
  readonly pickerRef: AddPhotos["pickerRef"];
  readonly pending: boolean;
  readonly compact?: boolean;
  readonly dateLabel?: string | undefined;
}) {
  return (
    <FilePick
      accept={["image/*"]}
      multiple
      onFilesChange={onPick}
      render={
        <Pressable
          ref={pickerRef}
          onClick={onPress}
          disabled={pending}
          aria-busy={pending || undefined}
          aria-description={dateLabel}
          className={cx(
            "flex items-center justify-center gap-1 rounded-chip border-2 border-dashed border-input text-primary-text enabled:active:bg-accent disabled:opacity-50",
            compact
              ? "h-target w-full px-2"
              : "relative aspect-square w-full flex-col overflow-hidden",
          )}
        />
      }
    >
      {compact ? (
        <span aria-hidden className="relative size-5 shrink-0">
          <span
            className={cx(
              "absolute inset-0 transition-opacity motion-reduce:transition-none",
              pending && "opacity-0",
            )}
          >
            <IconPlus size={20} />
          </span>
          <span
            className={cx(
              "absolute inset-0 transition-opacity motion-reduce:transition-none",
              !pending && "opacity-0",
            )}
          >
            <Spinner className={cx("size-5", !pending && "[animation-play-state:paused]")} />
          </span>
        </span>
      ) : (
        <IconPlus size={24} />
      )}
      <span className="whitespace-nowrap text-caption text-foreground">{m.record_photo_add()}</span>
    </FilePick>
  );
}
