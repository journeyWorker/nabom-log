import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { noteAlbumMonth, rereadAlbum } from "~/entities/insight/index.ts";
import {
  formatMonthTitle,
  monthOf,
  shiftMonth,
  todayOf,
  type LocalDate,
  type YearMonth,
} from "~/shared/lib/dates.ts";
import { useAskedMonth } from "~/shared/lib/history/index.ts";
import { AppBar, MonthSteps, MonthTitle } from "~/shared/ui/index.ts";
import { useDeviceCards } from "../model/use-device-cards.ts";
import { useHeldMoments } from "../model/use-held-photos.ts";
import { AlbumPhotoAdd, useAlbumSheet, type Cards } from "./album-photo-add.tsx";
import { MomentsSection, shownMonths } from "./moments-section.tsx";
import { MonthPageDoor } from "./month-page-door.tsx";

/**
 * 사진첩: the days a person left a photo or a diary on, by month, the latest first. The month is in the address, as on
 * the calendar. Nothing here counts what was done: the numbers are the growth tab's.
 *
 * What photos it shows is held for the visit (`useHeldMoments`), and one day at a time may be spoken of by the head
 * line instead of its card.
 */
export function AlbumPage() {
  const search = useSearch({ from: "/_app/album" });
  const navigate = useNavigate();
  const askedMonth = useAskedMonth();
  const thisMonth = monthOf(todayOf());
  const month: YearMonth = search.m ?? thisMonth;
  const held = useHeldMoments(month);
  const { moments, ofDevice, emptied, ask } = useDeviceCards(month, held);
  const goMonth = (target: YearMonth) => void navigate({ to: "/album", search: { m: target } });

  const client = useQueryClient();
  useEffect(() => noteAlbumMonth(month), [month]);
  /* left: what a write made old while the screen held it is read behind, once no screen holds it */
  useEffect(() => () => queueMicrotask(() => rereadAlbum(client)), [client]);

  /* the day the head line speaks of, and the earlier months asked for: another month starts with neither */
  const [claim, setClaim] = useState<{ readonly month: YearMonth; readonly day: LocalDate }>();
  const [more, setMore] = useState({ month, before: 0 });
  if (claim !== undefined && claim.month !== month) setClaim(undefined);
  if (more.month !== month) setMore({ month, before: 0 });
  const claimed = claim?.month === month ? claim.day : undefined;
  const before = more.month === month ? more.before : 0;
  const onClaim = useCallback(
    (day: LocalDate | undefined) => setClaim(day === undefined ? undefined : { month, day }),
    [month],
  );
  const cards: Cards =
    moments.status === "pending"
      ? "reading"
      : moments.status === "error"
        ? "unread"
        : new Set(
            shownMonths(moments.months, month, before).flatMap((each) =>
              each.cards.map((card) => card.day),
            ),
          );
  const sheet = useAlbumSheet();

  return (
    <main className="flex w-full flex-col gap-4 pb-6">
      <AppBar
        title={<MonthTitle month={month} />}
        titleLabel={formatMonthTitle(month)}
        actions={
          <MonthSteps
            away={month !== thisMonth}
            onStep={(by) => goMonth(shiftMonth(askedMonth(), by))}
            onToday={() => goMonth(thisMonth)}
          />
        }
      />
      <div data-arrive className="flex flex-col gap-4">
        <AlbumPhotoAdd cards={cards} claimed={claimed} onClaim={onClaim} onOpenSheet={sheet.show} />
        <MonthPageDoor month={month} moments={held} />
        <MomentsSection
          key={month}
          month={month}
          moments={moments}
          ofDevice={ofDevice}
          emptied={emptied}
          before={before}
          onMore={() => setMore({ month, before: before + 1 })}
          claimed={claimed}
          onOpenSheet={sheet.show}
          onPick={(day, bare) => {
            ask(bare);
            if (day === claimed) setClaim(undefined);
          }}
        />
        {sheet.sheet}
      </div>
    </main>
  );
}
