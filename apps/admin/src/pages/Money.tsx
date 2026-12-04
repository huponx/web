import { useTranslation } from "react-i18next";
import { PageTitle } from "../components/common";
import { SystemCategories } from "./SystemCategories";

/** The settings of the Money app that an administrator owns. */
export function Money() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle description={t("money.intro")}>{t("money.title")}</PageTitle>
      <SystemCategories />
    </>
  );
}
