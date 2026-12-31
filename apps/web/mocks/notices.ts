/**
 * The notices file of a build (`notices/plugin.ts`), which neither the dev server nor a test makes: an entry of each kind
 * the list has (packages of one source, one with no version, the longest text, a long name, a text of a whole repository), with texts the build ships.
 */
import { delay, http, HttpResponse, type HttpHandler } from "msw";
import avara from "../notices/licenses/avara-ui.txt?raw";
import ofl from "../notices/licenses/gaegu.txt?raw";
import lgpl from "../notices/licenses/libheif.txt?raw";
import posthog from "../notices/licenses/posthog-browser-common.txt?raw";
import mit from "../notices/licenses/shadcn-ui.txt?raw";
import { NOTICES_FILE, type Notice } from "../src/shared/pwa/notices-file.ts";
import { currentScenario, TROUBLES } from "./scenario.ts";

const radix = (name: string, version: string): Notice => ({
  name: `@radix-ui/${name}`,
  version,
  license: "MIT",
  source: "https://github.com/radix-ui/primitives",
  text: mit,
});

const NOTICES: ReadonlyArray<Notice> = [
  {
    name: "@posthog/browser-common",
    version: "0.14.2",
    license: "MIT",
    source: "https://github.com/PostHog/posthog-js",
    text: posthog,
    wholeRepository: true,
  },
  radix("primitive", "1.2.0"),
  radix("react-use-controllable-state", "1.3.0"),
  radix("react-slot", "1.5.0"),
  {
    name: "@trickfilm400/rollup-plugin-off-main-thread",
    version: "3.0.0-pre1",
    license: "Apache-2.0",
    source: "https://github.com/Trickfilm400/rollup-plugin-off-main-thread",
    text: "Apache License\nVersion 2.0, January 2004\nhttp://www.apache.org/licenses/",
  },
  {
    name: "Avara UI",
    license: "MIT",
    source: "https://github.com/AlgorizeTech/Avara-UI",
    text: avara,
  },
  {
    name: "Gaegu",
    version: "1.00",
    license: "OFL-1.1",
    source: "https://github.com/google/fonts/tree/main/ofl/gaegu",
    text: ofl,
  },
  {
    name: "cn",
    version: "0.5.2",
    license: "MIT",
    source: "https://github.com/shadcn-ui/cn",
    text: mit,
  },
  {
    name: "libheif",
    version: "1.23.7",
    license: "LGPL-3.0-or-later",
    source: "https://github.com/strukturag/libheif/tree/v1.23.7",
    text: lgpl,
  },
];

export const noticesHandler: HttpHandler = http.get(`*/${NOTICES_FILE}`, async () => {
  const trouble = TROUBLES[currentScenario()];
  if (trouble.offline) return HttpResponse.error();
  if (trouble.slow) await delay(1500);
  if (trouble.noticesStatus !== undefined)
    return new HttpResponse(null, { status: trouble.noticesStatus });
  return HttpResponse.json(NOTICES);
});
