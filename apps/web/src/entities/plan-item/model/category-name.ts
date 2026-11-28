import type { Category } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";

const NAMES: Readonly<Record<Category, Say>> = {
  todo: m.common_category_todo,
  appointment: m.common_category_appointment,
  anniversary: m.common_category_anniversary,
  important: m.common_category_important,
  fixed: m.common_category_fixed,
};

/** What a plan's category is called on screen (`할 일`, `약속`, ...). */
export const categoryName = (category: Category): string => NAMES[category]();
