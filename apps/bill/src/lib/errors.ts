import type { Translator } from "@huponx/ui-kit";

/** The text of a stable reason of the service (`errors.reason.<reason>`) in the language of the app; the stored message when the reason has no translation yet. */
export function reasonText(i18n: Translator, reason: string, fallback: string): string {
  const key = `errors.reason.${reason}`;
  return reason && i18n.exists(key) ? String(i18n.t(key)) : fallback;
}
