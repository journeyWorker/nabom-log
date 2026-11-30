import { useState } from "react";
import { usePrefs } from "~/shared/prefs/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconClose, IconPlusSquare } from "~/shared/ui/art/index.ts";
import { Banner, Button, IconButton } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { promptInstall, useInstallMode } from "../model/use-install-mode.ts";
import { InstallSteps } from "./install-steps.tsx";

/**
 * A line that offers the home screen: `앱 설치` where the browser can install (Android), `설치 방법` with the steps
 * where it cannot say so (iOS Safari). Nothing in an installed app or after it was closed on this device. It is there
 * when the screen opens, or not at all until the screen opens again: a browser that says only later that the app can be
 * installed (Android's `beforeinstallprompt` comes some moments after the page) does not make a line come in over what
 * the person is already reading, and push it down (D40). The person's own press (`앱 설치`, close) takes it away and it
 * closes where it is, so what is below slides.
 */
export function InstallGuide({ className }: { readonly className?: string }) {
  const mode = useInstallMode();
  const dismissed = usePrefs((prefs) => prefs.installDismissed);
  const dismiss = usePrefs((prefs) => prefs.dismissInstall);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [offered] = useState(mode !== "none");
  const shown = offered && !dismissed && mode !== "none";
  return (
    <>
      <Collapse show={shown}>
        <div className={className}>
          <Banner
            icon={<IconPlusSquare size={20} />}
            action={
              <span className="flex shrink-0 items-center gap-1">
                <Button
                  variant="outline"
                  size="touch"
                  onClick={() => (mode === "prompt" ? void promptInstall() : setStepsOpen(true))}
                >
                  {mode === "prompt" ? m.install_button() : m.install_ios_open()}
                </Button>
                <IconButton label={m.install_dismiss()} variant="ghost" onClick={dismiss}>
                  <IconClose size={20} />
                </IconButton>
              </span>
            }
          >
            {m.install_title()}
          </Banner>
        </div>
      </Collapse>
      {shown && mode === "steps" && <InstallSteps open={stepsOpen} onOpenChange={setStepsOpen} />}
    </>
  );
}
