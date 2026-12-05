import { useAuth } from "@huponx/auth-client";
import { Badge, Button, CategoryIcon, Card, Chooser, CardContent, CardDescription, CardHeader, CardTitle, ResponsiveDialog, SelectField, TextField, categoryName, useAction, useLoad } from "@huponx/ui-kit";
import { CATEGORY_COLOURS, CATEGORY_ICONS, colourClasses, iconOf } from "@huponx/ui-kit";
import { ArchiveRestore, Archive, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ROUTES } from "../authz";
import { ActionLabel, Actions, DataTable, ErrorAlert, Loading, ROW_ACTION } from "../components/common";
import { languages } from "../i18n";
import { useMoney } from "../money";
import type { SystemCategory } from "../money";

type Draft = Omit<SystemCategory, "id" | "archived" | "protected">;

const EMPTY: Draft = { key: "", kind: "expense", name: "", icon: "", colour: "", names: {}, position: 0, version: 0 };

function Form({ initial, onClose, onSaved }: { initial: Draft; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const api = useMoney();
  const act = useAction();
  const [d, setD] = useState<Draft>(initial);
  const isNew = initial.version === 0;
  // what the default icon of this category looks like (its own for a system key, else the generic one)
  const DefaultGlyph = iconOf({ systemKey: d.key });
  const given = Object.fromEntries(Object.entries(d.names).filter(([, n]) => n.trim()));
  const valid = /^[a-z][a-z0-9_]{1,31}$/.test(d.key) && d.name.trim() !== "";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (await act.run(() => api.saveSystemCategory({ ...d, name: d.name.trim(), names: given }))) {
      onSaved();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={isNew ? t("money.system.new") : t("money.system.edit")} description={t("money.system.formHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" data-testid="system-form">
        <ErrorAlert error={act.error} />
        <TextField label={t("money.system.key")} hint={t("money.system.keyHint")} value={d.key} disabled={!isNew} onChange={(e) => setD({ ...d, key: e.target.value })} maxLength={32} clearable={false} required />
        <SelectField
          label={t("money.system.kind")}
          value={d.kind}
          disabled={!isNew}
          onValueChange={(v) => setD({ ...d, kind: v as Draft["kind"] })}
          options={[
            { value: "expense", label: t("money.system.expense") },
            { value: "income", label: t("money.system.income") },
          ]}
        />
        <TextField label={t("money.system.name")} hint={t("money.system.nameHint")} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={100} clearable={false} required />
        <Chooser
          legend={t("money.system.icon")}
          value={d.icon}
          onChange={(icon) => setD({ ...d, icon })}
          options={[
            // only the chosen icon takes the colour
            { key: "", label: t("money.system.default"), render: d.icon === "" ? <CategoryIcon category={{ icon: "", colour: d.colour, systemKey: d.key }} /> : <DefaultGlyph className="size-5" aria-hidden="true" /> },
            ...Object.entries(CATEGORY_ICONS).map(([key, I]) => ({
              key,
              label: t(`money.system.icons.${key}`, { defaultValue: key }),
              render: key === d.icon ? <CategoryIcon category={{ icon: key, colour: d.colour, systemKey: "" }} /> : <I className="size-5" aria-hidden="true" />,
            })),
          ]}
        />
        <Chooser
          legend={t("money.system.colour")}
          value={d.colour}
          onChange={(colour) => setD({ ...d, colour })}
          preview={<CategoryIcon category={{ icon: d.icon, colour: d.colour, systemKey: d.key }} />}
          options={Object.keys(CATEGORY_COLOURS).map((key) => ({
            key,
            label: key ? t(`money.system.colours.${key}`, { defaultValue: key }) : t("money.system.default"),
            render: <span className={`size-6 rounded-full ${colourClasses({ colour: key, icon: "", systemKey: key ? "" : d.key })}`} aria-hidden="true" />,
          }))}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">{t("money.system.names")}</legend>
          {languages.map((l) => (
            <TextField key={l.code} label={l.label} value={d.names[l.code] ?? ""} onChange={(e) => setD({ ...d, names: { ...d.names, [l.code]: e.target.value } })} maxLength={100} />
          ))}
        </fieldset>
        <TextField
          label={t("money.system.position")}
          hint={t("money.system.positionHint")}
          type="number"
          inputMode="numeric"
          min={0}
          max={10000}
          value={String(d.position)}
          clearable={false}
          onChange={(e) => setD({ ...d, position: Number(e.target.value) || 0 })}
        />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!valid}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** The system categories every workspace shares: the administrator adds, renames, restyles and retires them. */
export function SystemCategories() {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const api = useMoney();
  const list = useLoad(() => api.systemCategories(), [api]);
  const act = useAction();
  const [editing, setEditing] = useState<Draft>();
  const write = can(ROUTES.putSystemCategory);
  const lang = i18n.resolvedLanguage ?? "en";

  async function toggle(c: SystemCategory) {
    if ((await act.run(() => (c.archived ? api.restoreSystemCategory(c.key) : api.archiveSystemCategory(c.key)).then(() => true))) !== undefined) list.reload();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <CardTitle>{t("money.system.title")}</CardTitle>
            <CardDescription>{t("money.system.intro")}</CardDescription>
          </div>
          {write ? (
            <Button onClick={() => setEditing(EMPTY)}>
              <Plus aria-hidden="true" />
              {t("money.system.add")}
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ErrorAlert error={list.error ?? act.error} />
        {list.loading && !list.data ? <Loading /> : null}
        {editing ? <Form initial={editing} onClose={() => setEditing(undefined)} onSaved={() => list.reload()} /> : null}
        {list.data ? (
          <DataTable<SystemCategory>
            rows={list.data}
            rowKey={(c) => c.id}
            columns={[
              {
                header: t("money.system.name"),
                cell: (c) => (
                  <span className="flex items-center gap-2">
                    <CategoryIcon category={{ icon: c.icon, colour: c.colour, systemKey: c.key }} />
                    <span className="flex flex-col">
                      <strong>{categoryName({ names: c.names, systemKey: c.key, defaultName: c.name }, lang)}</strong>
                      <code className="text-xs text-muted-foreground">{c.key}</code>
                    </span>
                  </span>
                ),
              },
              { header: t("money.system.kind"), cell: (c) => t(`money.system.${c.kind}`) },
              {
                header: t("money.system.names"),
                cell: (c) => (
                  <span className="flex flex-wrap gap-1">
                    {languages.map((l) =>
                      c.names[l.code] ? (
                        <Badge key={l.code} variant="secondary">
                          {l.code}: {c.names[l.code]}
                        </Badge>
                      ) : null,
                    )}
                  </span>
                ),
              },
              { header: t("money.system.position"), cell: (c) => <span className="tabular-nums">{c.position}</span> },
              {
                header: t("money.system.status"),
                cell: (c) => (
                  <span className="flex flex-wrap gap-1">
                    {c.archived ? <Badge>{t("money.system.retired")}</Badge> : <Badge variant="success">{t("money.system.active")}</Badge>}
                    {c.protected ? <Badge variant="warning">{t("money.system.protected")}</Badge> : null}
                  </span>
                ),
              },
              ...(write
                ? [
                    {
                      header: <span className="sr-only">{t("money.system.actions")}</span>,
                      className: "text-right",
                      cell: (c: SystemCategory) => (
                        <Actions>
                          <Button
                            variant="outline"
                            size="sm"
                            className={ROW_ACTION}
                            onClick={() => setEditing({ key: c.key, kind: c.kind, name: c.name, icon: c.icon, colour: c.colour, names: c.names, position: c.position, version: c.version })}
                            aria-label={t("money.system.editAria", { key: c.key })}
                          >
                            <ActionLabel icon={Pencil}>{t("calendar.edit")}</ActionLabel>
                          </Button>
                          {c.protected ? null : (
                            <Button variant="outline" size="sm" className={ROW_ACTION} onClick={() => void toggle(c)} aria-label={t(c.archived ? "money.system.restoreAria" : "money.system.retireAria", { key: c.key })}>
                              <ActionLabel icon={c.archived ? ArchiveRestore : Archive}>{t(c.archived ? "money.system.restore" : "money.system.retire")}</ActionLabel>
                            </Button>
                          )}
                        </Actions>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
