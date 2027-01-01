/**
 * The files of the build that is live go up again with the one about to be deployed (issue 187). A Worker has only the
 * files of the version it serves: a device that took the page of the build before and had not kept its files yet asked for
 * files that were gone, and could not open the app until it had the new page.
 *
 * The list is what the live page and the live service worker name: the build's own files only, as the worker's list is made
 * by the web build, before anything is added to its folder. So one generation is carried, and they do not pile up. A file
 * the new build has under the same name stays the new build's.
 */
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { lookup } from "node:dns/promises";
import { join } from "node:path";

/** One GET of a path of the live site. */
export type LiveSite = (path: string) => Promise<Response>;

/** The site at `origin`; nothing when its name is not there, as a custom domain is attached by the first deploy. */
export const liveSite = async (origin: string): Promise<LiveSite | undefined> => {
  try {
    await lookup(new URL(origin).hostname);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOTFOUND") return undefined;
    throw error;
  }
  return (path) => fetch(new URL(path, origin));
};

/** Where the live build names its files: the page's links and scripts, and the service worker's precache list. */
const LISTS = [
  { path: "/", name: /(?:src|href)="\/assets\/([^"/?#]+)"/g },
  { path: "/sw.js", name: /"url":"assets\/([^"/]+)"/g },
];

/**
 * The names of the live build's files under `/assets/`; none where no build is (the page and the worker are both `404`).
 * Throws when a list cannot be read: a deploy that does not know the files would take them away.
 */
export const liveAssetNames = async (site: LiveSite): Promise<ReadonlyArray<string>> => {
  const lists = await Promise.all(
    LISTS.map(async ({ path, name }) => {
      const response = await site(path);
      const text = await response.text();
      const names =
        response.status === 200 ? Array.from(text.matchAll(name), (found) => String(found[1])) : [];
      return { path, status: response.status, names };
    }),
  );
  if (lists.every(({ status }) => status === 404)) return [];
  const unread = lists.find(({ names }) => names.length === 0);
  if (unread !== undefined)
    throw new Error(
      `the files of the live build were not read: ${unread.path} answered ${unread.status} and names no file of /assets/`,
    );
  return [...new Set(lists.flatMap(({ names }) => names))];
};

export interface Carried {
  /** The names added to the build, and the bytes of them all. */
  readonly added: ReadonlyArray<string>;
  readonly bytes: number;
  /** What the live site did not give, with its answer: not added. */
  readonly refused: ReadonlyArray<string>;
}

/**
 * Adds to `<web>/assets` the live build's files that the new build has no file for. An answer that is not `200`, or that is
 * a page, is not the file and is not added: under `/assets/` it would be kept for a year under the file's name.
 */
export const carryAssets = async (site: LiveSite, web: string): Promise<Carried> => {
  const folder = join(web, "assets");
  const missing = (await liveAssetNames(site)).filter((name) => !existsSync(join(folder, name)));
  const answers = await Promise.all(
    missing.map(async (name) => {
      const response = await site(`/assets/${name}`);
      const type = response.headers.get("content-type") ?? "";
      if (response.status !== 200 || type.startsWith("text/html")) {
        await response.body?.cancel();
        return { name, refused: `${name} (${response.status} ${type})` };
      }
      const file = new Uint8Array(await response.arrayBuffer());
      await writeFile(join(folder, name), file);
      return { name, bytes: file.byteLength };
    }),
  );
  return {
    added: answers.flatMap((answer) => ("bytes" in answer ? [answer.name] : [])),
    bytes: answers.reduce((sum, answer) => sum + ("bytes" in answer ? answer.bytes : 0), 0),
    refused: answers.flatMap((answer) => ("refused" in answer ? [answer.refused] : [])),
  };
};

/** The deploys' step, between the web build and `cf build`, which copies the web build into what is uploaded. */
export const carryLiveAssets = async (who: string, origin: string, web: string): Promise<void> => {
  const site = await liveSite(origin);
  if (site === undefined) {
    console.log(`${who}: ${origin} is not there yet: no file of a build before to carry`);
    return;
  }
  const { added, bytes, refused } = await carryAssets(site, web);
  console.log(
    `${who}: carries ${added.length} files (${bytes} bytes) of the build that is live at ${origin}`,
  );
  if (refused.length > 0) console.warn(`${who}: not carried: ${refused.join(", ")}`);
};
