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
import { MonthPreview } from "./month-preview.tsx";
import { weekdayShortLabel } from "~/shared/lib/dates.ts";
import type { PageDraft } from "~/shared/outbox/index.ts";
import {
  Button,
  DraftNote,
  Field,
  FieldError,
  FieldLabel,
  SaveSlot,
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
};

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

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
            <span className="flex size-target items-center justify-center rounded-full border-2 border-transparent group-hover/toggle:bg-accent group-data-pressed/toggle:border-primary">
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
  onChange,
  error,
}: {
  readonly value: ReadonlyArray<number>;
  readonly onChange: (days: ReadonlyArray<number>) => void;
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
          onChange(normalizeDays(WEEKDAYS.filter((day) => keys.includes(String(day)))))
        }
        className="w-full justify-between"
      >
        {WEEKDAYS.map((day) => (
          <ToggleGroupItem
            key={day}
            value={String(day)}
            size="touch"
            className="w-target rounded-full border border-input bg-card px-0 text-body hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {weekdayShortLabel(day)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <FieldError id={errorId}>{error}</FieldError>
    </Field>
  );
}

/**
 * A routine's name (1 to 8 characters), color (one of five) and weekdays (one or more, none chosen at first): the body
 * of the page that adds a routine and of the page that changes one. What is wrong is said under the field and nothing
 * typed is lost: the fields are the page's `draft`, kept on the device (the page discards it when it saves). A form
 * opened on a routine shows its save button only once a name, color or weekday was changed (the way the detail of a
 * schedule does); the add form always has it.
 */
export function RoutineForm({
  draft,
  submitLabel,
  initial,
  extra,
  onSubmit,
}: {
  readonly draft: PageDraft<RoutineDraft>;
  readonly submitLabel: string;
  readonly initial?: RoutineDraft;
  /** More actions under the save button (archiving, resting). */
  readonly extra?: ReactNode;
  readonly onSubmit: (draft: RoutineDraft) => void | Promise<void>;
}) {
  const { name, color, days } = draft.value;
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [daysError, setDaysError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const changed =
    initial === undefined ||
    name.trim() !== initial.name ||
    color !== initial.color ||
    !sameDays(days, initial.days);

  const submit = (): void => {
    const trimmed = name.trim();
    const badName =
      trimmed.length === 0
        ? m.routine_name_required()
        : trimmed.length > NAME_MAX
          ? m.routine_name_too_long({ max: NAME_MAX })
          : undefined;
    const badDays = days.length === 0 ? m.routine_days_required() : undefined;
    setNameError(badName);
    setDaysError(badDays);
    if (badName === undefined && badDays === undefined && !saving) {
      /* the button waits while the device keeps the write, and the form with it (`Button pending`) */
      setSaving(true);
      void Promise.resolve(onSubmit({ name: trimmed, color, days })).finally(() =>
        setSaving(false),
      );
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <TextField
        label={m.routine_name_label()}
        note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
        value={name}
        onValueChange={(next) => {
          draft.patch({ name: next });
          setNameError(undefined);
        }}
        error={nameError}
        autoFocus={initial === undefined}
      />
      <ColorPicker value={color} onChange={(next) => draft.patch({ color: next })} />
      {/* the weekdays and the month they fall on: side by side from 600px */}
      <div className="flex flex-col gap-4 two:flex-row two:items-start">
        <div className="min-w-0 flex-1">
          <WeekdayPicker
            value={days}
            onChange={(next) => {
              draft.patch({ days: next });
              setDaysError(undefined);
            }}
            error={daysError}
          />
        </div>
        <div className="min-w-0 flex-1">
          <MonthPreview days={days} color={color} />
        </div>
      </div>
      {/* the place is held while nothing is changed: what is under it does not move when 저장 comes */}
      <SaveSlot show={changed}>
        <Button type="submit" size="primary" pending={saving} disabled={days.length === 0}>
          {submitLabel}
        </Button>
      </SaveSlot>
      {extra}
    </form>
  );
}
