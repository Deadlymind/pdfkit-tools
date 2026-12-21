"use client";

import { resolveMessage, type UiMessage } from "@/lib/files";
import { useLocale } from "@/use-locale";

export function Message({ value }: { value: UiMessage }) {
  useLocale();
  return <span translate="no">{resolveMessage(value)}</span>;
}
