import { Fade, MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";
import { useId } from "react";
import { m } from "~/shared/i18n/index.ts";
import { Alert, Switch } from "~/shared/ui/index.ts";
import { useNotifications } from "../model/use-notifications.ts";

/**
 * The settings row for the notifications of rain and snow on this device: a switch. Where the browser cannot take
 * notifications there is no row; where the device has refused them it is an `Alert` (`warning`) that says so and the way
 * to turn them on (a switch that cannot be turned on is not offered). Without a place chosen the switch is off and cannot
 * be turned on, and a line says the place comes first: no rain is told for a place that is not known.
 */
export function NotifyRow({ regionChosen }: { readonly regionChosen: boolean }) {
  const { state, pending, failed, toggle } = useNotifications();
  const id = useId();
  const body = () => {
    if (state === "hidden") return null;
    if (state === "blocked")
      return (
        <MotionRow key="blocked" className="p-2">
          <Alert tone="warning" role="status" title={m.weather_notify_blocked()}>
            {m.weather_notify_blocked_way()}
          </Alert>
        </MotionRow>
      );
    const note = !regionChosen
      ? m.weather_notify_need_region()
      : failed
        ? m.weather_notify_error()
        : undefined;
    return (
      <MotionRow
        key="switch"
        className="relative flex min-h-row items-center justify-between gap-3 px-4 py-2"
      >
        <div className="flex min-w-0 flex-col">
          {/* the label reaches over the whole row: a press anywhere on the named row turns the switch (48px tall), the switch is above it; its words are the switch's name */}
          <label id={`${id}-name`} htmlFor={id} className="text-body after:absolute after:inset-0">
            {m.weather_notify()}
          </label>
          <Fade inline face={note ?? false}>
            {note !== undefined &&
              (failed && regionChosen ? (
                <span role="alert" className="text-caption text-destructive">
                  {note}
                </span>
              ) : (
                <span className="text-caption text-muted-foreground">{note}</span>
              ))}
          </Fade>
        </div>
        <Switch
          id={id}
          labelledBy={`${id}-name`}
          checked={state === "on"}
          disabled={(!regionChosen && state !== "on") || pending}
          onCheckedChange={() => void toggle()}
        />
      </MotionRow>
    );
  };
  return <MotionRows>{body()}</MotionRows>;
}
