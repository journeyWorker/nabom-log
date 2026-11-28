import { useId, useState, type ReactNode } from "react";
import { useDayRecord, useEmotions, useMonthDays } from "../../model/use-reads.ts";
import { useRecordActions } from "../../model/use-record-actions.ts";
import type { EmotionState } from "@nabom/domain";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { openerProps, useRememberOpener } from "~/shared/lib/opener-focus.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { Button, SectionTitle } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { EmotionFace } from "../emotion-face.tsx";
import { LineField } from "./line-field.tsx";
import { MoodFaces } from "./mood-faces.tsx";
import { MoodSkeleton } from "./mood-skeleton.tsx";

/** The faces in a row of the choice. */
const PER_ROW = 5;

/** What names `감정 관리` for the focus to come back to when the page it opens is left. */
const MANAGE_OPENER = "moods";

/** The head of the section with `감정 관리` (the list of emotions is the person's, whatever day it is), and the body. */
function Section({
  canManage = true,
  unsent,
  onManage,
  children,
}: {
  /** False while the emotions cannot be read. */
  readonly canManage?: boolean;
  /** Whether a write of the section waits on the device with no connection: said in the head, which holds the place. None for a section that has no write (a day that has not come). */
  readonly unsent?: boolean;
  readonly onManage: () => void;
  readonly children?: ReactNode;
}) {
  const headingId = useId();
  const remember = useRememberOpener();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 pt-8">
      <div className="flex items-center justify-between gap-3">
        <SectionTitle id={headingId}>{m.record_section_mood()}</SectionTitle>
        {unsent !== undefined && <UnsentMark show={unsent} />}
        {canManage && (
          <Button
            {...openerProps(MANAGE_OPENER)}
            variant="ghost"
            size="touch"
            className="-mr-3 px-3 text-label text-muted-foreground"
            onClick={() => {
              /* the page is a screen of its own: the focus is back on this button when the day is */
              remember(MANAGE_OPENER);
              onManage();
            }}
          >
            {m.record_manage()}
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

/** The day's chosen face on one line: the face, its name and the way to choose another (or to close the choice). */
function ChosenMood({
  emotion,
  open,
  onToggle,
}: {
  readonly emotion: EmotionState;
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <div className="flex h-row items-center gap-3 pl-1">
      <span className="shrink-0 rounded-full ring-2 ring-primary-mark">
        <EmotionFace emotion={emotion} size={44} decorative />
      </span>
      <span className="min-w-0 flex-1 truncate text-body font-bold text-primary-text">
        {emotion.name}
      </span>
      <Button
        variant="ghost"
        size="touch"
        className="-mr-3 px-3 text-label text-muted-foreground"
        aria-expanded={open}
        onClick={onToggle}
      >
        {open ? m.common_close() : m.record_change()}
      </Button>
    </div>
  );
}

function OpenMood({
  date,
  online,
  onManage,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  readonly onManage: () => void;
}) {
  const emotions = useEmotions();
  const day = useDayRecord(date);
  const month = useMonthDays(monthOf(date));
  const actions = useRecordActions();
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "mood", date);
  const unsent = useUnsentAt(owner, "mood", date, online);
  const [changing, setChanging] = useState(false);
  const mood = day.record.mood;

  /* the choice is the visible emotions; the one the day was given stays even when it is hidden since */
  const choices = emotions.emotions.filter((emotion) => !emotion.hidden || emotion.id === mood);
  const chosen = mood === undefined ? undefined : emotions.byId.get(mood);
  const reads = [emotions.status, day.status];
  const status = reads.every((each) => each === "success")
    ? "success"
    : reads.includes("error")
      ? "error"
      : "pending";
  /* a read that cannot be answered is said once, at the foot of the page: here the place is left empty */
  const unread = status === "error" || (status === "pending" && !online);

  const press = (emotion: EmotionState): void => {
    if (mood === emotion.id) void actions.clearMood(date);
    else {
      setChanging(false);
      void actions.chooseMood(date, emotion.id);
    }
  };

  return (
    <Section canManage={!unread} unsent={unsent} onManage={onManage}>
      {status === "pending" && !unread && (
        <MoodSkeleton
          chosen={month.days.get(date)?.mood !== undefined}
          count={Math.ceil(choices.length / PER_ROW) * PER_ROW || 8}
        />
      )}
      {status === "success" && (
        <>
          <Collapse show={chosen !== undefined}>
            {chosen !== undefined && (
              <ChosenMood
                emotion={chosen}
                open={changing}
                onToggle={() => setChanging(!changing)}
              />
            )}
          </Collapse>
          <Collapse show={chosen === undefined || changing}>
            {/* room for the ring of a chosen face and of the focus, which the strip would cut */}
            <div className="p-1">
              <MoodFaces emotions={choices} selectedId={mood} onChoose={press} />
            </div>
          </Collapse>
          <RefusalLines messages={reasons} />
          <LineField date={date} held={day.record.line} online={online} />
        </>
      )}
    </Section>
  );
}

/**
 * The 감정 section of a day: the day's emotion and the one line, and `감정 관리` to the page of the emotions. Before one
 * is chosen the faces are there, five to a row; once chosen the section is the chosen face on one line with `바꾸기`,
 * which opens the faces again (the chosen one has a ring; pressing it takes the choice off). A day that has not come
 * has neither the faces nor the line, and says nothing in their place: the date above says why.
 */
export function DayMood({
  date,
  online,
  onManage,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  /** `감정 관리`: the page of the person's emotions. */
  readonly onManage: () => void;
}) {
  return date > todayOf() ? (
    <Section onManage={onManage} />
  ) : (
    <OpenMood key={date} date={date} online={online} onManage={onManage} />
  );
}
