/**
 * The file a build writes the notices of the third-party code and assets it ships to (`notices/plugin.ts`), at the root
 * of the app. It is no part of the app's own files: whoever shows it asks the server for it. Both the build and the app
 * read this module, so it holds nothing that runs.
 */
export const NOTICES_FILE = "third-party-notices.json";

export interface Notice {
  readonly name: string;
  /** Not there for source copied into the repository, which has no release of its own. */
  readonly version?: string;
  readonly license: string;
  readonly source: string;
  readonly text: string;
  /** The text is the licence file of the whole source repository, which holds more than this package (and other licences than its own). Not there in a file of an older build. */
  readonly wholeRepository?: true;
}
