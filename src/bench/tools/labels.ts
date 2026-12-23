// What is printed as the number of a page.
import { t } from "@/i18n";

export const formats = ["n", "page-n", "n-of-total", "page-n-of-total", "dash-n"] as const;
export type Format = (typeof formats)[number];
export function labelOf(format: Format, page: number | string, total: number | string): string {
  switch (format) {
    case "page-n":
      return t("Page {page}", { page });
    case "page-n-of-total":
      return t("Page {page} of {total}", { page, total });
    case "n-of-total":
      return `${page} / ${total}`;
    case "dash-n":
      return `– ${page} –`;
    default:
      return `${page}`;
  }
}
