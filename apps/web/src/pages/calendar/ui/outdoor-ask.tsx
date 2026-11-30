import { useEffect, useRef, useState } from "react";
import { InstallSteps, useInstallMode } from "~/features/install-guide/index.ts";
import { useNotifications } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { Alert, Button } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";

/**
 * The line under `야외` of a plan's page when it is turned on: an `Alert` of Ttottungi's (`brand`, no title) `비나 눈 소식이 생기면 알려 줄까요?` with `알림 받기` (the
 * browser asks for the permission in that press) and `괜찮아요` (this device is not asked again; the settings turn it on).
 * In an iPhone's Safari tab, where notifications cannot be had, it says to add the app to the home screen and shows the
 * steps. It opens in 200ms when the switch is turned on and only then: a plan that was outdoors when its page opened
 * does not ask. It is nothing where the browser cannot take notifications, where this device has answered, where they
 * are on, and where the device has refused them (the settings say so).
 */
export function OutdoorAsk({ outdoor }: { readonly outdoor: boolean }) {
  const { state, pending, toggle } = useNotifications();
  const mode = useInstallMode();
  const asked = usePrefs((prefs) => prefs.notifyAsked);
  const answer = usePrefs((prefs) => prefs.askedNotify);
  const [steps, setSteps] = useState(false);
  const was = useRef(outdoor);
  const [turned, setTurned] = useState(false);
  useEffect(() => {
    if (outdoor && !was.current) setTurned(true);
    if (!outdoor) setTurned(false);
    was.current = outdoor;
  }, [outdoor]);
  const ios = state === "hidden" && mode === "steps";
  const askable = state === "off" || ios;
  return (
    <>
      <Collapse show={turned && outdoor && !asked && askable} opens={0.2} closes={0.2}>
        <div className="px-1 pt-2 pb-3">
          <Alert
            tone="brand"
            role="status"
            action={
              <>
                {ios ? (
                  <Button size="touch" onClick={() => setSteps(true)}>
                    {m.weather_ask_ios_way()}
                  </Button>
                ) : (
                  <Button size="touch" pending={pending} onClick={() => void toggle()}>
                    {m.weather_ask_yes()}
                  </Button>
                )}
                <Button variant="ghost" size="touch" disabled={pending} onClick={answer}>
                  {m.weather_ask_no()}
                </Button>
              </>
            }
          >
            {ios ? m.weather_ask_ios() : m.weather_ask()}
          </Alert>
        </div>
      </Collapse>
      {ios && <InstallSteps open={steps} onOpenChange={setSteps} />}
    </>
  );
}
