/** The mock of the `data` plugin (exports and imports): its state, its operations and its file routes. */
import { exportImplementations } from "./exports.ts";
import { importImplementations } from "./imports.ts";

export { dataFileHandlers } from "./files.ts";
export const dataImplementations = { ...exportImplementations, ...importImplementations };
