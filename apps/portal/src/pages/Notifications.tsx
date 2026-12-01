import { useAuth } from "@huponx/auth-client";
import { AutoSaveSwitchRow, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DoneAlert, ErrorAlert, Label, Loading, PageTitle, SelectField, SwitchRow, TimePicker, canonicalTimeZone, currentEndpoint, pushSupported, subscribeThisDevice, timeZoneOptions, unsubscribeThisDevice, useAction, useLoad, useConfirm, SplitButton } from "@huponx/ui-kit";
import { BellRing, CircleCheck, Send } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** What the gateway answers (protojson): `disabledChannels` and the booleans are empty or false when unset. */
interface Category {
  category: string;
  mandatory?: boolean;
  channels?: string[];
  disabledChannels?: string[];
}

interface Preferences {
  categories?: Category[];
  quietHours?: { enabled?: boolean; from?: string; to?: string; timezone?: string };
  telegram?: { available?: boolean; linked?: boolean };
  push?: { available?: boolean; publicKey?: string; endpoints?: string[] };
}

interface Binding {
  code: string;
  link: string;
  expiresAt: string | number;
}

const PREFS = "/api/notifications/preferences";
const BINDING = "/api/notifications/telegram-binding";
const CHANNELS = ["email", "telegram", "in_app", "push"] as const;
/** Capabilities of the gateway (routes.yaml) a category is reserved to: the others have no such notification to turn off. */
const CATEGORY_NEEDS: Record<string, string> = { admin: "registrations.approve" };
const PUSH = "/api/notifications/push-subscription";

/**
 * A channel that needs a step of its own (a Telegram chat, a browser): the icon, the name with its state, what it does, and
 * the one action on the right (below on a phone). `children` is what the action brings (the code to send, an error).
 */
function ChannelCard({ icon: Icon, title, description, on, status, meta, stateId, action, children }: {
  icon: LucideIcon;
  title: string;
  description: string;
  on: boolean;
  status: string;
  meta?: string;
  stateId: string;
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className={`grid size-10 shrink-0 place-items-center rounded-lg ${on ? "bg-success/15 text-success-ink" : "bg-muted text-muted-foreground"}`} aria-hidden="true">
              <Icon className="size-5" />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <CardTitle>{title}</CardTitle>
                <span className="flex items-center gap-2" data-testid={stateId}>
                  <Badge variant={on ? "success" : "secondary"}>
                    {on ? <CircleCheck aria-hidden="true" /> : null}
                    {status}
                  </Badge>
                  {meta ? <span className="text-xs text-muted-foreground">{meta}</span> : null}
                </span>
              </div>
              <CardDescription>{description}</CardDescription>
            </div>
          </div>
          <div className="shrink-0 sm:ml-auto [&>button]:w-full sm:[&>button]:w-auto">{action}</div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function TelegramCard({ linked, reload }: { linked: boolean; reload: () => void }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  const a = useAction();
  const [binding, setBinding] = useState<Binding>();

  // while a code waits for the bot, look for the link every few seconds, and stop when it is made or the code expires
  useEffect(() => {
    if (!binding || linked) return;
    const stop = Number(binding.expiresAt) * 1000;
    const timer = setInterval(() => {
      if (Date.now() > stop) setBinding(undefined);
      else reload();
    }, 3000);
    return () => clearInterval(timer);
  }, [binding, linked, reload]);

  async function start() {
    const b = await a.run(() => client.api<Binding>("POST", BINDING));
    if (b) setBinding(b);
  }

  async function unlink() {
    await a.run(async () => {
      await client.api("DELETE", BINDING);
      setBinding(undefined);
      reload();
    }, t("notificationSettings.telegram.unlinked"));
  }

  return (
    <ChannelCard
      icon={Send}
      title={t("notificationSettings.telegram.title")}
      description={t("notificationSettings.telegram.description")}
      on={linked}
      status={linked ? t("notificationSettings.telegram.linked") : t("notificationSettings.telegram.notLinked")}
      stateId="telegram-state"
      action={
        linked ? (
          <Button variant="outline" busy={a.busy} onClick={() => void unlink()}>
            {t("notificationSettings.telegram.unlink")}
          </Button>
        ) : (
          <Button busy={a.busy} onClick={() => void start()}>
            {binding ? t("notificationSettings.telegram.newCode") : t("notificationSettings.telegram.link")}
          </Button>
        )
      }
    >
      {!linked && binding ? (
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="telegram-binding">
          <p>{t("notificationSettings.telegram.openLink")}</p>
          <a className="w-fit font-medium text-primary underline" href={binding.link} target="_blank" rel="noopener noreferrer">
            {t("notificationSettings.telegram.open")}
          </a>
          <p className="text-muted-foreground">
            {t("notificationSettings.telegram.orSend")} <code className="rounded bg-muted px-1">/start {binding.code}</code>
          </p>
        </div>
      ) : null}
      <ErrorAlert error={a.error} />
      <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
    </ChannelCard>
  );
}

/** Browser notifications on this device: asks for the permission, subscribes, and tells courier. */
function PushCard({ publicKey, endpoints, reload }: { publicKey: string; endpoints: string[]; reload: () => void }) {
  const { t } = useTranslation();
  const { client } = useAuth();
  const a = useAction();
  const { confirm, dialog } = useConfirm({ title: t("notificationSettings.push.disableAllTitle"), confirm: t("notificationSettings.push.disableAll"), cancel: t("common.cancel"), close: t("common.close") });
  const [mine, setMine] = useState<string>();
  const [permission, setPermission] = useState<string>(typeof Notification === "undefined" ? "default" : Notification.permission);

  // this browser has a subscription that courier knows
  useEffect(() => {
    void currentEndpoint().then(setMine);
  }, [endpoints]);
  const on = mine !== undefined && endpoints.includes(mine);

  async function enable() {
    const r = await a.run(async () => {
      const sub = await subscribeThisDevice(publicKey);
      await client.api("POST", PUSH, sub);
      return sub.endpoint;
    }, t("notificationSettings.push.enabled"));
    setPermission(Notification.permission);
    if (r) {
      setMine(r);
      reload();
    }
  }

  async function disable() {
    await a.run(async () => {
      const endpoint = await unsubscribeThisDevice();
      if (endpoint) await client.api("DELETE", `${PUSH}?${new URLSearchParams({ endpoint })}`);
      setMine(undefined);
      reload();
    }, t("notificationSettings.push.disabled"));
  }

  // every device of the user, this one included (its own subscription may not be known to courier any more)
  async function disableAll() {
    if (!(await confirm({ message: t("notificationSettings.push.disableAllMessage", { count: endpoints.length }) }))) return;
    await a.run(async () => {
      const own = await unsubscribeThisDevice();
      const all = new Set(endpoints);
      if (own) all.add(own);
      const results = await Promise.allSettled([...all].map((endpoint) => client.api("DELETE", `${PUSH}?${new URLSearchParams({ endpoint })}`)));
      setMine(undefined);
      reload();
      const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (failed) throw failed.reason; // the devices that were removed are gone from the list; the error says some were not
    }, t("notificationSettings.push.disabledAll"));
  }
  const several = endpoints.length > 1 || (endpoints.length > 0 && !on);

  return (
    <ChannelCard
      icon={BellRing}
      title={t("notificationSettings.push.title")}
      description={t("notificationSettings.push.description")}
      on={on}
      status={on ? t("notificationSettings.push.on") : t("notificationSettings.push.off")}
      meta={t("notificationSettings.push.devices", { count: endpoints.length })}
      stateId="push-state"
      action={
        <SplitButton
          size="default"
          variant={on ? "outline" : "default"}
          menuLabel={t("notificationSettings.push.more")}
          testId="push-actions"
          busy={a.busy}
          // on a phone the buttons fill the row, the main one taking what the chevron leaves
          className="w-full sm:w-auto [&>button:first-child]:flex-1 sm:[&>button:first-child]:flex-none"
          actions={[
            on
              ? { key: "disable", label: t("notificationSettings.push.disable"), onSelect: () => void disable() }
              : { key: "enable", label: t("notificationSettings.push.enable"), onSelect: () => void enable() },
            ...(several ? [{ key: "disable-all", label: t("notificationSettings.push.disableAll"), onSelect: () => void disableAll(), destructive: true }] : []),
          ]}
        />
      }
    >
      {dialog}
      {permission === "denied" ? <p className="text-sm text-destructive">{t("notificationSettings.push.denied")}</p> : null}
      <ErrorAlert error={a.error instanceof Error && a.error.message === "permission-denied" ? new Error(t("notificationSettings.push.denied")) : a.error} />
      <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
    </ChannelCard>
  );
}

function Form({ prefs }: { prefs: Preferences }) {
  const { t, i18n } = useTranslation();
  const { client, can } = useAuth();
  const categories = prefs.categories ?? [];
  // a category reserved to some users is not listed to the others (it is still sent back as it was when saving)
  const listed = categories.filter((c) => !CATEGORY_NEEDS[c.category] || can(CATEGORY_NEEDS[c.category]!));
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  // what is stored: a switch stores this plus its own change, never the times typed below and not saved yet
  const q = prefs.quietHours;
  const [stored, setStored] = useState(() => ({
    off: Object.fromEntries(categories.map((c) => [c.category, c.disabledChannels ?? []])) as Record<string, string[]>,
    quiet: q?.enabled === true,
    from: q?.from || "22:00",
    to: q?.to || "07:00",
    zone: canonicalTimeZone(q?.timezone || browserZone),
  }));
  // the quiet hours card is a draft until its Save is pressed; the channel switches store on their own
  const a = useAction();
  const [quiet, setQuiet] = useState(stored.quiet);
  const [from, setFrom] = useState(stored.from);
  const [to, setTo] = useState(stored.to);
  const [zone, setZone] = useState(stored.zone);
  const zones = useMemo(() => timeZoneOptions(zone), [zone]);

  const body = (off: Record<string, string[]>, quiet: { on: boolean; from: string; to: string; zone: string }) => ({
    categories: categories.filter((c) => !c.mandatory).map((c) => ({ category: c.category, disabledChannels: off[c.category] ?? [] })),
    quietHours: quiet.on ? { enabled: true, from: quiet.from, to: quiet.to, timezone: quiet.zone } : { enabled: false },
  });

  async function saveChannel(category: string, channel: string, on: boolean) {
    const rest = (stored.off[category] ?? []).filter((c) => c !== channel);
    const off = { ...stored.off, [category]: on ? rest : [...rest, channel] };
    await client.api("PUT", PREFS, body(off, { on: stored.quiet, from: stored.from, to: stored.to, zone: stored.zone }));
    setStored((cur) => ({ ...cur, off }));
  }

  // the switch, the times and the zone together, with the channels as stored
  async function save() {
    await a.run(async () => {
      await client.api("PUT", PREFS, body(stored.off, { on: quiet, from, to, zone }));
      setStored((cur) => ({ ...cur, quiet, from, to, zone }));
    }, t("notificationSettings.saved"));
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("notificationSettings.channels.title")}</CardTitle>
          <CardDescription>{t("notificationSettings.channels.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {listed.map((c) => (
            // a group of divs, not a <fieldset>: WebKit sizes a fieldset used as a flex container wrongly (the card got a tall empty bottom)
            <div key={c.category} role="group" aria-labelledby={`category-title-${c.category}`} data-testid={`category-${c.category}`}>
              <div id={`category-title-${c.category}`} className="flex items-center gap-2 text-sm font-semibold">
                {t(`notificationSettings.categories.${c.category}`, { defaultValue: c.category })}
                {c.mandatory ? <Badge variant="secondary">{t("notificationSettings.alwaysOn")}</Badge> : null}
              </div>
              <div className="flex flex-col gap-3">
                {CHANNELS.filter((ch) => c.channels?.includes(ch)).map((ch) => (
                  <AutoSaveSwitchRow
                    key={ch}
                    label={t(`notificationSettings.channel.${ch}`)}
                    checked={c.mandatory ? true : !(stored.off[c.category] ?? []).includes(ch)}
                    disabled={c.mandatory}
                    onSave={(on) => saveChannel(c.category, ch, on)}
                  />
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("notificationSettings.quiet.title")}</CardTitle>
          <CardDescription>{t("notificationSettings.quiet.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <SwitchRow label={t("notificationSettings.quiet.enable")} checked={quiet} onChange={setQuiet} />
          {quiet ? (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="quiet-from">{t("notificationSettings.quiet.from")}</Label>
                <TimePicker id="quiet-from" aria-label={t("notificationSettings.quiet.from")} className="w-full" value={from} onChange={setFrom} clearable={false} locale={i18n.resolvedLanguage} />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="quiet-to">{t("notificationSettings.quiet.to")}</Label>
                <TimePicker id="quiet-to" aria-label={t("notificationSettings.quiet.to")} className="w-full" value={to} onChange={setTo} clearable={false} locale={i18n.resolvedLanguage} />
              </div>
              <div className="min-w-0">
                <SelectField label={t("notificationSettings.quiet.timezone")} value={zone} onValueChange={setZone} options={zones.map((z) => ({ value: z, label: z }))} />
              </div>
            </div>
          ) : null}
          <ErrorAlert error={a.error} />
          <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
          <div className="flex justify-end">
            <Button busy={a.busy} onClick={() => void save()}>
              {t("common.save")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/** Settings, Notifications: which categories reach the user on which channel, quiet hours, and the Telegram chat. */
export function Notifications() {
  const { t } = useTranslation();
  const { client } = useAuth();
  const prefs = useLoad(() => client.api<Preferences>("GET", PREFS), [client]);
  const d = prefs.data;
  return (
    <>
      <PageTitle description={t("notificationSettings.description")}>{t("notificationSettings.title")}</PageTitle>
      {prefs.error ? (
        <ErrorAlert error={prefs.error} />
      ) : d ? (
        <div className="mt-4 flex flex-col gap-4">
          {/* the form keeps what it stored: it is remounted only when the other cards reload the preferences */}
          <Form key={JSON.stringify([d.categories, d.quietHours])} prefs={d} />
          {d.telegram?.available ? <TelegramCard linked={d.telegram.linked === true} reload={prefs.reload} /> : null}
          {d.push?.available && d.push.publicKey && pushSupported() ? <PushCard publicKey={d.push.publicKey} endpoints={d.push.endpoints ?? []} reload={prefs.reload} /> : null}
        </div>
      ) : (
        <Loading />
      )}
    </>
  );
}
