import { MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";
import { useState } from "react";
import { InstallSteps, promptInstall, useInstallMode } from "~/features/install-guide/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconPlusSquare } from "~/shared/ui/art/index.ts";
import { Item } from "~/shared/ui/index.ts";

/**
 * The settings row for the home screen: there whether or not the offer on the first screen was closed. It looks like the rows
 * that open a screen and does what the offer does: the browser's own install dialog where it can, the steps where it
 * cannot say so. An installed app, or a browser with nothing to offer, has no row.
 */
export function InstallRow() {
  const mode = useInstallMode();
  const [stepsOpen, setStepsOpen] = useState(false);
  return (
    <MotionRows>
      {mode !== "none" && (
        <MotionRow key="install">
          <Item
            onClick={() => (mode === "prompt" ? void promptInstall() : setStepsOpen(true))}
            title={m.install_title()}
            actions={<IconPlusSquare size={20} className="shrink-0" />}
          />
          {mode === "steps" && <InstallSteps open={stepsOpen} onOpenChange={setStepsOpen} />}
        </MotionRow>
      )}
    </MotionRows>
  );
}
