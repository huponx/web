import type { AuthClient } from "@huponx/auth-client";
import { useCallback, useEffect, useState } from "react";

const APP = "money";

interface Raw {
  settingsJson?: string;
  settings_json?: string;
}

/** The own settings of the Money app (identity_user_settings): the stored JSON object, `{}` when there is none or it is not one. */
async function readSettings(client: AuthClient): Promise<Record<string, unknown>> {
  const r = await client.api<Raw>("GET", `/api/me/settings?app=${APP}`);
  try {
    const v: unknown = JSON.parse(r.settingsJson ?? r.settings_json ?? "{}");
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export type MoneyKeyboard = "numeric" | "text";

export interface Preferences {
  hideBalances: boolean;
  moneyKeyboard: MoneyKeyboard;
  ready: boolean;
  setHideBalances: (on: boolean) => Promise<void>;
  setMoneyKeyboard: (v: MoneyKeyboard) => Promise<void>;
}

/**
 * The own settings of the user: whether the balances are hidden until tapped, and the keyboard of the amount fields. They
 * are stored on the server so they follow the user to every device. `ready` is false until they are read, so a figure is
 * never shown and then hidden. A failed read leaves the defaults (balances shown, numeric keyboard).
 */
export function usePrivacy(client: AuthClient): Preferences {
  const [hide, setHide] = useState(false);
  const [keyboard, setKeyboard] = useState<MoneyKeyboard>("numeric");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    readSettings(client)
      .then((s) => {
        if (!live) return;
        setHide(s.hideBalances === true);
        setKeyboard(s.moneyKeyboard === "text" ? "text" : "numeric");
      })
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [client]);
  /** Shows the value at once, saves it, and puts the old one back when that fails. */
  const save = useCallback(
    async <T,>(key: string, value: T, set: (v: T) => void, before: T) => {
      set(value);
      try {
        // PUT replaces the whole object: read it again so the other keys (and other devices' changes) are kept
        const current = await readSettings(client);
        await client.api("PUT", "/api/me/settings", { app: APP, settings_json: JSON.stringify({ ...current, [key]: value }) });
      } catch (e) {
        set(before);
        throw e;
      }
    },
    [client],
  );
  const setHideBalances = useCallback((on: boolean) => save("hideBalances", on, setHide, hide), [save, hide]);
  const setMoneyKeyboard = useCallback((v: MoneyKeyboard) => save("moneyKeyboard", v, setKeyboard, keyboard), [save, keyboard]);
  return { hideBalances: hide, moneyKeyboard: keyboard, ready, setHideBalances, setMoneyKeyboard };
}
