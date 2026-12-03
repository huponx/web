import type { ConfirmLabels } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";

/** The texts of the confirmation dialog of the kit in the language of the app. */
export function useConfirmLabels(): ConfirmLabels {
  const { t } = useTranslation();
  return { title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") };
}
