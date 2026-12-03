import { translateApiError } from "@huponx/ui-kit";
import type { UiMessages } from "@huponx/ui-kit";
import type { i18n as I18n, TFunction } from "i18next";

/** The texts of the shared components of the kit (loading, field errors, ...) and of the errors of the gateway, in the language of the app. */
export function uiMessages(t: TFunction, i18n: I18n): Partial<UiMessages> {
  return {
    loading: t("common.loading"),
    somethingWrong: t("common.somethingWrong"),
    apiError: (e: unknown) => translateApiError(e, i18n, t("common.somethingWrong")),
    required: t("common.required"),
    invalidEmail: t("common.invalidEmail"),
    invalidFormat: t("common.invalidFormat"),
    clearField: (label: string) => t("common.clearField", { label }),
    saving: t("common.autoSaving"),
    saved: t("common.autoSaved"),
    empty: t("common.empty"),
    close: t("common.close"),
    loadMore: t("common.loadMore"),
    none: t("common.none"),
  };
}
