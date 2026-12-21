import type { Announcements } from "@dnd-kit/core";
import { t } from "@/i18n";

export function sortAccessibility(items: readonly { id: string }[], kind: "page" | "file") {
  const position = (id: string | number) => ({
    position: items.findIndex((item) => item.id === id) + 1,
    total: items.length,
  });
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("Moving item at position {position} of {total}.", position(active.id)),
    onDragOver: ({ over }) => over
      ? t("Position {position} of {total}", position(over.id))
      : t("Outside the drop area."),
    onDragEnd: ({ over }) => over
      ? t("Item moved to position {position} of {total}.", position(over.id))
      : t("Move cancelled."),
    onDragCancel: () => t("Move cancelled."),
  };
  return {
    announcements,
    screenReaderInstructions: {
      draggable: kind === "page"
        ? t("To pick up a page, press Space or Enter. Use the arrow keys to move it, then press Space or Enter again to drop it, or Escape to cancel.")
        : t("To pick up a file, press Space or Enter. Use the arrow keys to move it, then press Space or Enter again to drop it, or Escape to cancel."),
    },
  };
}
