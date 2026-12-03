import { PageTitle } from "@huponx/ui-kit";
import { Plug, Settings, UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useEvn } from "../context";

/** What does not fit the bottom bar of a phone: the rest of the menu as big targets. */
export function More() {
  const { t } = useTranslation();
  const { workspace } = useEvn();
  const base = `/w/${workspace.id}`;
  const items = [
    { to: `${base}/accounts`, label: t("nav.accounts"), icon: Plug },
    { to: `${base}/workspace`, label: t("nav.workspace"), icon: UsersRound },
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
