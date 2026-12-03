import { PageTitle } from "@huponx/ui-kit";
import { useAuth } from "@huponx/auth-client";
import { CalendarDays, Plug, Repeat, Settings, UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ROUTES } from "../authz";
import { useBill } from "../context";

/** What does not fit the bottom bar of a phone: the rest of the menu as big targets. */
export function More() {
  const { t } = useTranslation();
  const { workspace } = useBill();
  const { can } = useAuth();
  const base = `/w/${workspace.id}`;
  const items = [
    { to: `${base}/calendar`, label: t("nav.calendar"), icon: CalendarDays },
    { to: `${base}/recurring`, label: t("nav.recurring"), icon: Repeat },
    { to: `${base}/workspace`, label: t("nav.workspace"), icon: UsersRound },
    ...(can(ROUTES.integrations) ? [{ to: `${base}/integrations`, label: t("nav.integrations"), icon: Plug }] : []),
    { to: `${base}/settings`, label: t("nav.settings"), icon: Settings },
  ];
  return (
    <>
      <PageTitle>{t("nav.more")}</PageTitle>
      <ul className="grid grid-cols-2 gap-3">
        {items.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-lg border bg-card p-3 text-sm font-medium hover:bg-accent">
              <i.icon className="size-6 text-primary" aria-hidden="true" />
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
