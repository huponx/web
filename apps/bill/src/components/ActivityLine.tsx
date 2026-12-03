import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ActivityItem } from "../billApi";

/**
 * One sentence of the activity list. Each action has a whole sentence per language (`activity.by.*` when somebody did
 * it, `activity.auto.*` when the system did: a Finance event, the worker), with the name of the bill inside it, so a
 * language orders the words as it needs. An action with no sentence shows its code.
 */
export function ActivityLine({ item, who, base }: { item: ActivityItem; who: string; base: string }) {
  const { t, i18n } = useTranslation();
  const hasActor = !!item.actorId;
  const keys = (hasActor ? ["by", "auto"] : ["auto", "by"]).map((k) => `activity.${k}.${item.action}`);
  const key = keys.find((k) => i18n.exists(k));
  const name = item.billName;
  // the name is a link to the bill when there is one
  const bill = item.billId ? <Link to={`${base}/bills/${item.billId}`} className="font-medium underline-offset-4 hover:underline" /> : <span className="font-medium" />;
  return <Trans i18nKey={key ?? "activity.fallback"} values={{ who: hasActor ? who : t("activity.system"), bill: name, action: item.action }} components={{ b: bill }} />;
}
