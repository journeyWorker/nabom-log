import { useState } from "react";
import { DayPhotoAdd } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { BottomSheet, Button, DrawerTitle, IconButton } from "~/shared/ui/index.ts";
import { IconCalendar, IconClose } from "~/shared/ui/art/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";

/** The day next to the chooser makes the destination visible before anything is picked. */
export function AlbumPhotoAdd({ initialDay }: { readonly initialDay?: LocalDate }) {
  const today = todayOf();
  const [chosen, setChosen] = useState<LocalDate>();
  const [picking, setPicking] = useState(false);
  const day = chosen ?? initialDay ?? today;
  return (
    <div data-slot="album-photo-add" className="flex items-center gap-2 px-margin">
      <Button
        variant="ghost"
        size="touch"
        className="w-24 shrink-0 px-2"
        aria-haspopup="dialog"
        aria-expanded={picking}
        onClick={() => setPicking(true)}
      >
        <IconCalendar size={20} />
        {formatShortWeekday(day)}
      </Button>
      <DayPhotoAdd date={day} className="w-28" />
      <BottomSheet open={picking} onOpenChange={setPicking}>
        <div className="flex items-center justify-between">
          <DrawerTitle>{m.growth_album_photo_date()}</DrawerTitle>
          <IconButton label={m.common_close()} variant="ghost" onClick={() => setPicking(false)}>
            <IconClose />
          </IconButton>
        </div>
        <DayCalendar
          mode="day"
          selected={day}
          max={today}
          onSelect={(date) => {
            setChosen(date);
            setPicking(false);
          }}
        />
      </BottomSheet>
    </div>
  );
}
