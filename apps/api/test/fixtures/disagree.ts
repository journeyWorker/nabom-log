import { app } from "@nabom/application";
import { setup } from "@nabom/contract";
import { defineApp } from "@nabom/kernel";

// The setup turns on `app` and `trial`; the array has only `app`. This file must not compile.
export const broken = defineApp({ setup, plugins: [app()], profile: "T1" });
