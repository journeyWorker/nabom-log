import fsd from "@feature-sliced/steiger-plugin";
import { defineConfig } from "steiger";

// Feature-Sliced Design (ADR 0011). `routes/` holds the router's file routes and is not a layer.
// Every steiger rule is on.
export default defineConfig([
  ...fsd.configs.recommended,
  { ignores: ["./src/routes/**", "./src/routeTree.gen.ts", "./src/main.tsx"] },
]);
