import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerServiceWorker } from "~/shared/pwa/index.ts";
import { startDevice } from "./app/start-device.ts";
import { startSession } from "./app/session.ts";
import { Providers } from "./app/bootstrap.tsx";
import "./app/styles/index.css";

/** The mock server runs only under the dev server; the build drops this branch and never imports `mocks/`. */
const startMocks = async (): Promise<void> => {
  if (import.meta.env.DEV && import.meta.env["VITE_MOCK"] === "1") {
    const { startMocks: start } = await import("../mocks/start.ts");
    await start();
  }
};

const root = document.getElementById("root");
if (root === null) throw new Error("#root is missing");

/* the app's frame is kept for the next open; asked first, so nothing below that waits can keep it from being asked */
registerServiceWorker();
await startMocks();
/* the device's store is the last person's (the old single database is moved first), before anything reads it. It waits for no more than a few seconds: the first screen is drawn whatever the store does (`start-device.ts`) */
const start = await startDevice();
/* before the first screen asks for anything: the gate of a waiting sign-out and what the end of a session does */
startSession();
createRoot(root).render(
  <StrictMode>
    <Providers start={start} />
  </StrictMode>,
);
