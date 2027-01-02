import { m, type Say } from "~/shared/i18n/index.ts";

/**
 * The name a person knows each screen by, for the router's pattern of it (what a report carries as `screen`, with
 * the trailing slash of an index route left off). Every route a signed-in person can be on has one: a test walks the
 * route tree and fails for a route that has none, so an address is never what a person reads.
 */
export const SCREEN_NAMES: Readonly<Record<string, Say>> = {
  "/": m.common_tab_day,
  "/calendar": m.common_tab_calendar,
  "/day": m.common_tab_day,
  "/day/$date": m.common_tab_day,
  "/day/$date/items/$id": m.day_form_title_edit,
  "/day/$date/review": m.common_tab_day,
  "/someday": m.common_tab_todo,
  "/someday/$id": m.common_tab_todo,
  "/someday/place": m.plan_sheet_title,
  "/someday/routines/new": m.routine_add,
  "/someday/routines/$id": m.routine_form_title_edit,
  "/someday/write/schedule": m.someday_write_schedule,
  "/someday/write/event": m.someday_write_event,
  "/growth": m.common_tab_growth,
  "/album": m.common_tab_album,
  "/moods": m.record_manage_title,
  "/routines": m.routine_manage,
  "/routines/new": m.routine_add,
  "/routines/rest": m.routine_rest_title,
  "/routines/$id": m.routine_form_title_edit,
  "/feedback": m.feedback_title,
  "/feedback-sent": m.feedback_sent_list,
  "/rejected": m.rejected_title,
  "/invites": m.auth_invites,
  "/settings": m.settings_title,
  "/settings/export": m.backup_export_title,
  "/settings/import": m.backup_import_title,
  "/settings/day-start": m.settings_day_start,
  "/settings/weather": m.weather_settings,
  "/settings/weather/region": m.weather_region,
  "/settings/tokens": m.tokens_title,
  "/settings/tokens/new": m.tokens_form_title,
  "/settings/logins": m.logins_title,
  "/settings/licenses": m.settings_licenses,
};

/** The screen's name; a pattern with no name here (a route added and not named) is shown as it is. */
export const screenNameOf = (pattern: string): string => {
  const key = Object.hasOwn(SCREEN_NAMES, pattern) ? SCREEN_NAMES[pattern] : undefined;
  return key === undefined ? pattern : key();
};
