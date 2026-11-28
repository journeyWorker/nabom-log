import { m } from "~/shared/i18n/index.ts";
import { ListRow } from "~/shared/ui/index.ts";
import { useNotifications } from "../model/use-notifications.ts";

/**
 * The settings row for the notifications of rain and snow on this device. It is not there where the browser cannot take
 * notifications; where the device has refused them it is a line that says so and the way to turn them on (a press that
 * cannot do anything is not offered).
 */
export function NotifyRow() {
  const { state, pending, failed, toggle } = useNotifications();
  if (state === "hidden") return null;
  if (state === "blocked")
    return (
      <li className="flex min-h-row flex-col justify-center gap-0.5 px-4 py-2">
        <span className="text-body">{m.weather_notify_blocked()}</span>
        <span className="text-caption text-muted-foreground">{m.weather_notify_blocked_way()}</span>
      </li>
    );
  return (
    <li>
      <ListRow
        title={m.weather_notify()}
        subtitle={failed ? m.weather_notify_error() : undefined}
        invalid={failed}
        pending={pending}
        trailing={state === "on" ? m.weather_notify_on() : m.weather_notify_off()}
        onClick={() => void toggle()}
      />
    </li>
  );
}
