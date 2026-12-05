import { Alert } from "@huponx/ui-kit";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Maintenance } from "./client";
import { useAuth } from "./react";

const OFF: Maintenance = { mode: "off" };
const POLL_MS = 30_000;
const POLL_MAINTENANCE_MS = 15_000;

/**
 * The maintenance state of the gateway: asked when the app opens, every 30 s (15 s during a maintenance), when the window
 * gets the focus again, and at once when an API call is answered with the error code `maintenance`.
 */
export function useMaintenance(): Maintenance {
  const { client } = useAuth();
  const [state, setState] = useState<Maintenance>(OFF);
  const mode = state.mode;

  useEffect(() => {
    let cancelled = false;
    const ask = () => {
      void client.maintenance().then((m) => {
        if (!cancelled) setState((prev) => (prev.mode === m.mode && prev.message === m.message && prev.starts_at === m.starts_at && prev.retry_after === m.retry_after && prev.expires_at === m.expires_at ? prev : m));
      });
    };
    ask();
    const timer = setInterval(ask, mode === "off" ? POLL_MS : POLL_MAINTENANCE_MS);
    const onFocus = () => ask();
    window.addEventListener("focus", onFocus);
    const off = client.onMaintenance(ask);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      off();
    };
  }, [client, mode]);

  return state;
}

export interface MaintenanceBannerProps {
  /** Called when a blocking maintenance ends. Defaults to reloading the page, to get fresh data. */
  onEnd?: () => void;
}

/**
 * The notice of a planned (`announce`) or running (`block`) maintenance, on top of the app. The texts are the `maintenance.*`
 * keys of the app's translations. A blocking one cannot be closed; both vanish when the mode is `off` again.
 */
export function MaintenanceBanner({ onEnd }: MaintenanceBannerProps) {
  const { t, i18n } = useTranslation();
  const m = useMaintenance();
  const [dismissed, setDismissed] = useState(false);
  const was = useRef<Maintenance["mode"]>("off");

  useEffect(() => {
    const prev = was.current;
    was.current = m.mode;
    if (m.mode === "off") setDismissed(false);
    if (prev === "block" && m.mode === "off") (onEnd ?? (() => window.location.reload()))();
  }, [m.mode, onEnd]);

  if (m.mode === "off") return null;
  const lang = i18n.resolvedLanguage ?? "en";
  const when = m.starts_at && !Number.isNaN(Date.parse(m.starts_at)) ? new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(m.starts_at)) : undefined;

  if (m.mode === "announce") {
    if (dismissed) return null;
    return (
      <Alert variant="warning" aria-live="polite" onClose={() => setDismissed(true)} closeLabel={t("maintenance.close")} data-testid="maintenance-banner">
        <p className="font-semibold">{when ? t("maintenance.announceAt", { time: when }) : t("maintenance.announce")}</p>
        {m.message ? <p className="opacity-90">{m.message}</p> : null}
      </Alert>
    );
  }
  const minutes = m.retry_after && m.retry_after > 0 ? Math.max(1, Math.round(m.retry_after / 60)) : undefined;
  return (
    <Alert variant="destructive" role="status" aria-live="polite" data-testid="maintenance-banner">
      <p className="font-semibold">{t("maintenance.block")}</p>
      {m.message ? <p className="opacity-90">{m.message}</p> : null}
      {minutes ? <p className="opacity-90">{t("maintenance.retry", { minutes })}</p> : null}
    </Alert>
  );
}
