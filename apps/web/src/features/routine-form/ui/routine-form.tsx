import {
  NAME_MAX,
  ROUTINE_COLORS,
  normalizeDays,
  sameDays,
  type RoutineColor,
} from "@nabom/domain";
import { useId, useState, type ReactNode } from "react";
import { RoutineDot } from "~/entities/routine/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { weekdayShortLabel } from "~/shared/lib/dates.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import type { PageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  DraftNote,
  Field,
  FieldError,
  FieldLabel,
  PageFoot,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
} from "~/shared/ui/index.ts";

const COLOR_NAMES: Readonly<Record<RoutineColor, Say>> = {
  green: m.routine_color_green,
  coral: m.routine_color_coral,
  yellow: m.routine_color_yellow,
  blue: m.routine_color_blue,
  purple: m.routine_color_purple,
};

/** A type, not an interface: it is the record a draft holds. */
export type RoutineDraft = {
  readonly name: string;
  readonly color: RoutineColor;
  readonly days: ReadonlyArray<number>;
  /** `요일 없이(할 때마다)` is chosen: no weekday, as against none chosen yet. */
  readonly anyday: boolean;
};

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const NO_WEEKDAY = "none";

function ColorPicker({
  value,
  onChange,
}: {
  readonly value: RoutineColor;
  readonly onChange: (color: RoutineColor) => void;
}) {
  const label = useId();
  return (
    <Field className="gap-2">
      <FieldLabel id={label}>{m.routine_color_label()}</FieldLabel>
      <ToggleGroup
        aria-labelledby={label}
        value={[value]}
        onValueChange={(keys) => {
          const next = ROUTINE_COLORS.find((color) => keys.includes(color));
          if (next !== undefined) onChange(next);
        }}
        className="w-full justify-between"
      >
        {ROUTINE_COLORS.map((color) => (
          <ToggleGroupItem
            key={color}
            value={color}
            className="h-auto w-16 flex-col gap-1 px-0 hover:bg-transparent aria-pressed:bg-transparent"
          >
            <span className="flex size-target items-center justify-center rounded-full group-hover/toggle:bg-accent group-data-pressed/toggle:selected-mark">
              <RoutineDot color={color} className="size-sticker" />
            </span>
            <span className="text-caption text-muted-foreground group-data-pressed/toggle:font-bold group-data-pressed/toggle:text-foreground">
              {COLOR_NAMES[color]()}
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

function WeekdayPicker({
  value,
  anyday,
  onChange,
  error,
}: {
  readonly value: ReadonlyArray<number>;
  readonly anyday: boolean;
  readonly onChange: (days: ReadonlyArray<number>, anyday: boolean) => void;
  readonly error: string | undefined;
}) {
  const label = useId();
  const errorId = useId();
  return (
    <Field className="gap-2" data-invalid={error !== undefined}>
      <FieldLabel id={label}>{m.routine_days_label()}</FieldLabel>
      <ToggleGroup
        multiple
        aria-labelledby={label}
        aria-describedby={error === undefined ? undefined : errorId}
        value={value.map(String)}
        onValueChange={(keys) =>
          onChange(normalizeDays(WEEKDAYS.filter((day) => keys.includes(String(day)))), false)
        }
        className="w-full justify-between"
      >
        {WEEKDAYS.map((day) => (
          <ToggleGroupItem
            key={day}
            value={String(day)}
            size="touch"
            className="w-target rounded-full border border-input bg-card px-0 text-body hover:bg-accent aria-pressed:selected-mark aria-pressed:font-bold"
          >
            {weekdayShortLabel(day)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {/* `요일 없이` is the other answer of the same question: choosing it clears the weekdays, choosing a weekday clears it */}
      <ToggleGroup
        aria-label={m.routine_no_weekday_chip()}
        value={anyday ? [NO_WEEKDAY] : []}
        onValueChange={(keys) => onChange([], keys.includes(NO_WEEKDAY))}
        className="w-full"
      >
        <ToggleGroupItem
          value={NO_WEEKDAY}
          size="touch"
          className="rounded-full border border-input bg-card px-4 text-body hover:bg-accent aria-pressed:selected-mark aria-pressed:font-bold"
        >
          {m.routine_no_weekday_chip()}
        </ToggleGroupItem>
      </ToggleGroup>
      <FieldError id={errorId}>{error}</FieldError>
    </Field>
  );
}

/** What draws the month a routine falls on: given by the page, which holds the calendar. */
export type RoutineMonthSlot = (
  days: ReadonlyArray<number>,
  color: RoutineColor,
  routineId: string | undefined,
) => ReactNode;

/**
 * A routine's name (1 to 8 characters), color (one of five) and weekdays (one or more, or `요일 없이`; none chosen at first): the body
 * of the page that adds a routine and of the page that changes one. What is wrong is said under the field and nothing
 * typed is lost: the fields are the page's `draft`, kept on the device (the page discards it when it saves). A form
 * opened on a routine has its save button in the page's foot bar, enabled once a name, color or weekday was changed (the
 * way the plan's page does); the add form has it at its end. The name's length is counted beside its label as it is typed.
 */
export function RoutineForm({
  draft,
  submitLabel,
  initial,
  extra,
  routineId,
  renderMonth,
  onSubmit,
}: {
  readonly draft: PageDraft<RoutineDraft>;
  readonly submitLabel: string;
  readonly initial?: RoutineDraft;
  /** More actions under the save button (archiving, resting). */
  readonly extra?: ReactNode;
  /** The routine that is changed (none in the form that adds one): the calendar shows the days it was done. */
  readonly routineId?: string;
  /** The month the routine falls on, as the page draws it (the calendar is the page's: a feature does not hold it). */
  readonly renderMonth: RoutineMonthSlot;
  readonly onSubmit: (draft: RoutineDraft) => void | Promise<void>;
}) {
  const { name, color, days, anyday } = draft.value;
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [daysError, setDaysError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const formId = useId();
  const changed =
    initial === undefined ||
    name.trim() !== initial.name ||
    color !== initial.color ||
    !sameDays(days, initial.days) ||
    anyday !== initial.anyday;

  /* a name past the limit is said in its place as it is typed, not when the button is pressed */
  const length = name.trim().length;
  const tooLong = length > NAME_MAX;
  const tooLongSaid = m.routine_name_too_long({ max: NAME_MAX });

  const submit = (): void => {
    const trimmed = name.trim();
    const badName = trimmed.length === 0 ? m.routine_name_required() : undefined;
    const unchosen = days.length === 0 && !anyday;
    const badDays = unchosen ? m.routine_days_required() : undefined;
    setNameError(badName);
    setDaysError(badDays);
    if (badName === undefined && badDays === undefined && !tooLong && !saving) {
      /* the button waits while the device keeps the write, and the form with it (`Button pending`) */
      setSaving(true);
      void Promise.resolve(onSubmit({ name: trimmed, color, days, anyday })).finally(() =>
        setSaving(false),
      );
    }
  };

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <TextField
        label={m.routine_name_label()}
        note={
          <span className="flex min-w-0 items-center gap-2">
            <DraftNote restored={draft.restored} onRevert={draft.revert} />
            <span
              className={`tabular shrink-0 text-caption ${tooLong ? "font-bold text-foreground" : "text-muted-foreground"}`}
            >
              {m.routine_name_count({ count: length, max: NAME_MAX })}
            </span>
          </span>
        }
        value={name}
        onValueChange={(next) => {
          draft.patch({ name: next });
          setNameError(undefined);
        }}
        error={tooLong ? tooLongSaid : nameError}
        autoFocus={initial === undefined}
      />
      <ColorPicker value={color} onChange={(next) => draft.patch({ color: next })} />
      {/* the weekdays and the month they fall on: side by side from 600px */}
      <div className="flex flex-col gap-4 two:flex-row two:items-start">
        <div className="min-w-0 flex-1">
          <WeekdayPicker
            value={days}
            anyday={anyday}
            onChange={(next, none) => {
              draft.patch({ days: next, anyday: none });
              setDaysError(undefined);
            }}
            error={daysError}
          />
        </div>
        <div className="min-w-0 flex-1">
          {/* a routine that is not made has no day done, so with `요일 없이` there is nothing to show: it folds away in place */}
          <Collapse show={!(anyday && initial === undefined)}>
            {renderMonth(days, color, routineId)}
          </Collapse>
        </div>
      </div>
      {initial === undefined ? (
        <Button type="submit" size="primary" pending={saving} disabled={tooLong}>
          {submitLabel}
        </Button>
      ) : (
        /* a routine that is changed has its button in the bar at the foot of the page, there from the first look and not enabled until something is changed: the button coming would push 쉬기 and 보관 down (as the plan's page does) */
        <PageFoot>
          <Button
            type="submit"
            form={formId}
            size="primary"
            className="w-full"
            pending={saving}
            disabled={!changed || tooLong}
          >
            {submitLabel}
          </Button>
        </PageFoot>
      )}
      {extra}
    </form>
  );
}
