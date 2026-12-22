/**
 * What `cf build` makes of the API's Worker, in a folder of the test's own. `cf` writes to `.cloudflare/output` of the
 * project it stands in, one build at a time, so a test that built in `apps/api` would take the build of a deploy, or of
 * another test, from under it. The folder has the shape of the repo (`apps/api`, `apps/web`) and its files are links to the
 * real ones: the config, the entry and the bundler are the ones a deploy uses, and only the web builds and the output are
 * the test's.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bin, ROOT } from "../lib/run.ts";

export interface WorkerTree {
  /** `apps/api` of the tree: where `cf` and `vp preview` run. */
  readonly api: string;
  /** The folder the web build of a mode belongs in, empty. */
  readonly web: Readonly<Record<"dev" | "prod", string>>;
  /** Runs `cf build --mode <mode>` over the web build that is there and gives the folder of what it wrote. */
  readonly build: (mode: "dev" | "prod") => string;
  readonly remove: () => void;
}

/** What `cf build` reads of `apps/api`: not its `.dev.vars`, and not what an earlier build left there. */
const PROJECT = ["cloudflare.config.ts", "vite.config.ts", "package.json", "node_modules", "src"];

export const workerTree = (): WorkerTree => {
  const root = mkdtempSync(join(tmpdir(), "nabom-worker-"));
  const api = join(root, "apps/api");
  const web = { dev: join(root, "apps/web/dist-qa"), prod: join(root, "apps/web/dist") };
  for (const folder of [api, web.dev, web.prod]) mkdirSync(folder, { recursive: true });
  for (const name of ["package.json", "node_modules"])
    symlinkSync(join(ROOT, name), join(root, name));
  for (const name of PROJECT) symlinkSync(join(ROOT, "apps/api", name), join(api, name));
  return {
    api,
    web,
    build: (mode) => {
      // the test runner's NODE_ENV would build a Worker no deploy builds
      const { NODE_ENV: _test, ...env } = process.env;
      const ran = spawnSync(bin("cf"), ["build", "--mode", mode], {
        cwd: api,
        env,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      });
      if (ran.status !== 0) throw new Error(`cf build --mode ${mode}:\n${ran.stdout}${ran.stderr}`);
      return join(api, ".cloudflare/output/v1");
    },
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
};
