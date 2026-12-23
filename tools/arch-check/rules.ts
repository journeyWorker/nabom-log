/**
 * Every structure rule of this repo, in the order their findings are printed. Layer and dependency rules are
 * `.dependency-cruiser.cjs`'s (main.ts runs both); the rest of docs/agents/architecture-backend.md 4 is here, as our
 * own code: no external pack is needed to run `bun run check`.
 */
import type { ArchRule } from "./rule.ts";
import {
  effectRunOnlyAtEntry,
  envOnlyAtEntry,
  noAmbientTime,
  noEffectPromise,
  noJsonParse,
  noSyncFsOutsideTry,
} from "./rules-boundaries.ts";
import {
  effectFnPortMethods,
  noSilentSwallow,
  noUncheckedCasts,
  taggedErrorTags,
} from "./rules-effect.ts";
import { languageServiceGate, maxFileLines } from "./rules-files.ts";
import { innerPackagesOnlyDefine } from "./rules-inner.ts";
import { migrationsOnlyAdd } from "./rules-migrations.ts";
import { pluginOwnsItsNames } from "./rules-repo.ts";
import { routesFollowUrlRules } from "./rules-routes.ts";
import { sharedUiUsed } from "./rules-shared-ui.ts";
import {
  dateColourRoles,
  errorColourRoles,
  filledDestructive,
  noPrimitiveColor,
  noRetiredToken,
  noVividCssImport,
  radiusRoles,
  rowColourRoles,
} from "./rules-style.ts";
import { noRawColor, tokenContrast, tokenParity, tokenScale } from "./rules-tokens.ts";
import { trackingPlan } from "./rules-tracking.ts";
import { uiTokenConsistency, webHeadlessDependencies } from "./rules-ui-tokens.ts";
import {
  copyDenylist,
  interactionViaSharedUi,
  maxComponentSize,
  noRawKorean,
  reducedMotionFollowed,
} from "./rules-web.ts";

export type { ArchRule, CheckContext, Violation } from "./rule.ts";

export const RULES: ReadonlyArray<ArchRule> = [
  noAmbientTime,
  noEffectPromise,
  noSyncFsOutsideTry,
  noJsonParse,
  effectFnPortMethods,
  noUncheckedCasts,
  taggedErrorTags,
  effectRunOnlyAtEntry,
  envOnlyAtEntry,
  innerPackagesOnlyDefine,
  maxFileLines,
  noSilentSwallow,
  languageServiceGate,
  pluginOwnsItsNames,
  migrationsOnlyAdd,
  routesFollowUrlRules,
  noRawKorean,
  copyDenylist,
  maxComponentSize,
  interactionViaSharedUi,
  sharedUiUsed,
  reducedMotionFollowed,
  tokenParity,
  tokenContrast,
  tokenScale,
  noRawColor,
  noPrimitiveColor,
  noRetiredToken,
  noVividCssImport,
  radiusRoles,
  dateColourRoles,
  rowColourRoles,
  errorColourRoles,
  filledDestructive,
  uiTokenConsistency,
  trackingPlan,
  webHeadlessDependencies,
];
