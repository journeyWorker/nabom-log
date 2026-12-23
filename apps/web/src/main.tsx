import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { appSheetOn, registerServiceWorker } from "~/shared/pwa/index.ts";
import { watchWindowHeight } from "~/shared/lib/window/index.ts";
import { readBootWait } from "~/widgets/app-shell/index.ts";
import { loadRepeatDays } from "~/entities/plan-item/index.ts";
import { afterFirstScreen } from "./app/first-screen.ts";
import { startDevice } from "./app/start-device.ts";
import { queryClient } from "./app/query-client.ts";
import { router } from "./app/router.tsx";
import { startSession } from "./app/session.ts";
import { configureBuild, startTelemetry } from "./app/telemetry.ts";
import { Providers } from "./app/bootstrap.tsx";
import "./app/styles/index.css";

/** The mock server runs only under the dev server; the build drops this branch and never imports `mocks/`. */
const startMocks = async (): Promise<void> => {
  if (import.meta.env.DEV && import.meta.env["VITE_MOCK"] === "1") {
    const { startMocks: start } = await import("../mocks/start.ts");
    await start();
  }
};

/* what the build is, before any request leaves: every request names the build */
configureBuild();
/* the window's own height (not what the soft keyboard leaves) is on the root before the first screen, for the layout's CSS */
watchWindowHeight();
/* the spinner the page shows while the app loads is read before the app replaces it: the app's own goes on from it */
readBootWait();

const root = document.getElementById("root");
if (root === null) throw new Error("#root is missing");

/* the app's frame is kept for the next open; asked first, so nothing below that waits can keep it from being asked */
registerServiceWorker();
await startMocks();
/* the device's store is the last person's (the old single database is moved first), before anything reads it. It waits for no more than a few seconds: the first screen is drawn whatever the store does (`start-device.ts`) */
const start = await startDevice();
/* before the first screen asks for anything: the gate of a waiting sign-out and what the end of a session does */
startSession();
/* PostHog is told what the app does; it loads once the first screen is drawn (or an error is told, or none is drawn for ten seconds) and the app does not wait for it */
startTelemetry(router, queryClient);
/* what counts a repeat's days is there before the person has written a repeat. failure-policy: what could not be had is asked for again when a repeat waits (`repeatDaysFor`) */
afterFirstScreen(router, () => void loadRepeatDays().catch(() => undefined));
/* nothing of the app is drawn before its style sheet is on: the page links it so that it does not hold the paper's first paint */
await appSheetOn();
createRoot(root).render(
  <StrictMode>
    <Providers start={start} />
  </StrictMode>,
);
