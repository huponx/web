import { AccountMenuView, portalHref, rememberLanguageChoice, useAccountLocale, useAccountProfile, useAccountTheme } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import { AVATAR_CHANGED } from "./avatar-events";
import { useAuth } from "./react";

/** What the account menu reads of GET /api/me. */
interface Me {
  user?: { name?: string; avatar?: string; locale?: string; theme?: string };
}

/**
 * Current language of the UI (the base language of a regional one, e.g. "vi" for "vi-VN") and a way to change it: at once in the
 * UI and, best effort, in the account (identity_users.locale). `storageKey` is where the browser remembers the choice.
 */
export function useLanguage(storageKey: string) {
  const { i18n } = useTranslation();
  const { client } = useAuth();
  return {
    language: i18n.resolvedLanguage ?? "en",
    setLanguage: (code: string) => {
      void i18n.changeLanguage(code);
      rememberLanguageChoice(storageKey, code);
      client.api("PUT", "/api/me", { locale: code }).catch(() => undefined); // the choice is kept in the browser anyway
    },
  };
}

export interface AccountMenuProps {
  /** The languages of the app, by the code of their translations. */
  languages: readonly { code: string; label: string }[];
  /** Where the browser remembers the language chosen. */
  languageStorageKey: string;
  /** The address of the portal; without it the menu has no way back. */
  portalUrl?: string;
  /** An item for the page of the user's own settings or profile; `labelKey` is a key of the translations of the app. */
  settings?: { to: string; labelKey: string };
}

/**
 * Name and picture of the user, read with GetMe (it needs no permission) and again when the profile changes
 * (`announceAvatarChanged`); the menu has the way back to the portal (profile and password live there), the settings, the
 * language and Sign out. Language and theme are the ones of the account, so they are the same in every app (each is on its
 * own origin). The texts are the `shell.*` keys of the translations of the app.
 */
export function AccountMenu({ languages, languageStorageKey, portalUrl, settings }: AccountMenuProps) {
  const { t, i18n } = useTranslation();
  const { user, client, logout } = useAuth();
  const profile = useAccountProfile(user?.sub, () => client.api<Me>("GET", "/api/me").then((r) => (r.user ? { name: r.user.name, avatar: r.user.avatar, locale: r.user.locale, theme: r.user.theme || "" } : undefined)), AVATAR_CHANGED);
  useAccountTheme(profile?.theme, (theme) => client.api("PUT", "/api/me", { theme }));
  useAccountLocale(
    profile?.locale,
    i18n.resolvedLanguage ?? "en",
    languages.map((l) => l.code),
    (code) => void i18n.changeLanguage(code),
    languageStorageKey,
  );
  const { language, setLanguage } = useLanguage(languageStorageKey);
  const href = portalHref(portalUrl);
  return (
    <AccountMenuView
      name={profile?.name || user?.name || user?.email || user?.sub || ""}
      image={profile?.avatar || undefined}
      label={t("shell.userMenu")}
      portal={href ? { href, label: t("shell.portal") } : undefined}
      settings={settings ? { to: settings.to, label: t(settings.labelKey) } : undefined}
      language={{ label: t("shell.language"), value: language, options: languages.map((l) => ({ value: l.code, label: l.label })), onChange: setLanguage }}
      signOut={{ label: t("shell.signOut"), onSelect: () => void logout() }}
    />
  );
}
