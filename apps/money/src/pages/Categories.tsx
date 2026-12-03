import {
  ActionLabel,
  Actions,
  Badge,
  Button,
  Chooser,
  Collapse,
  DataTable,
  ErrorAlert,
  PageTitle,
  ResponsiveDialog,
  ROW_ACTION,
  SelectField,
  Tabs,
  TabsList,
  TabsTrigger,
  TextField,
  tone,
  useAction,
  useConfirm,
  CategoryIcon,
  CATEGORY_COLOURS,
  CATEGORY_ICONS,
  colourClasses,
  iconOf,
} from "@huponx/ui-kit";
import { Archive, ArchiveRestore, GitMerge, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { Category, CategoryKind } from "../finance";
import { languages } from "../i18n";

function NameDialog({ kind, category, onClose }: { kind: CategoryKind; category?: Category; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, reload } = useFinanceContext();
  const act = useAction();
  const [name, setName] = useState(category?.defaultName ?? "");
  const [icon, setIcon] = useState(category?.icon ?? "");
  const [colour, setColour] = useState(category?.colour ?? "");
  const DefaultGlyph = iconOf({ systemKey: category?.systemKey });
  const [names, setNames] = useState<Record<string, string>>(category?.names ?? {});
  // an empty language is not sent: it means the default name or the built-in translation
  const given = Object.fromEntries(Object.entries(names).filter(([, n]) => n.trim()));
  // a system category is shared by every workspace: only an administrator changes its name, icon and colour
  const system = !!category?.systemKey;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await act.run(() => (category ? api.updateCategory(category.id, category.version, name.trim(), given, icon, colour) : api.createCategory(kind, name.trim(), given, icon, colour)));
    if (r) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={category ? t("categories.edit") : t("categories.new")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {system ? (
          <p className="text-sm text-muted-foreground" data-testid="system-note">
            {t("categories.systemNote", { name: category.defaultName })}
          </p>
        ) : null}
        {system ? null : <TextField label={t("categories.defaultName")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />}
        {system ? null : (
          <Chooser
            legend={t("categories.icon")}
            value={icon}
            onChange={setIcon}
            options={[
              // only the chosen icon takes the colour
              { key: "", label: t("categories.iconDefault"), render: icon === "" ? <CategoryIcon category={{ icon: "", colour, systemKey: category?.systemKey ?? "" }} /> : <DefaultGlyph className="size-5" aria-hidden="true" /> },
              ...Object.entries(CATEGORY_ICONS).map(([key, I]) => ({ key, label: t(`categories.icons.${key}`), render: key === icon ? <CategoryIcon category={{ icon: key, colour, systemKey: "" }} /> : <I className="size-5" aria-hidden="true" /> })),
            ]}
          />
        )}
        {system ? null : (
          <Chooser
            legend={t("categories.colour")}
            value={colour}
            onChange={setColour}
            preview={<CategoryIcon category={{ icon, colour, systemKey: category?.systemKey ?? "" }} />}
            options={Object.keys(CATEGORY_COLOURS).map((key) => ({
              key,
              label: key ? t(`categories.colours.${key}`) : t("categories.iconDefault"),
              render: <span className={`size-6 rounded-full ${colourClasses({ colour: key, icon: "", systemKey: key ? "" : (category?.systemKey ?? "") })}`} aria-hidden="true" />,
            }))}
          />
        )}
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">{t("categories.names")}</legend>
          <p className="text-sm text-muted-foreground">{t("categories.namesHint")}</p>
          {languages.map((l) => (
            <TextField key={l.code} label={l.label} value={names[l.code] ?? ""} placeholder={category?.systemNames[l.code] ?? ""} onChange={(e) => setNames((n) => ({ ...n, [l.code]: e.target.value }))} maxLength={100} />
          ))}
        </fieldset>
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!name.trim()}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function MergeDialog({ category, onClose }: { category: Category; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, reload, categories } = useFinanceContext();
  const act = useAction();
  const options = categories.filter((c) => c.kind === category.kind && !c.archived && c.id !== category.id);
  const [into, setInto] = useState(options[0]?.id ?? "");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await act.run(() => api.mergeCategory(category.id, into))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("categories.merge")} description={t("categories.mergeHint", { name: category.name })}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <SelectField label={t("categories.mergeInto")} value={into} onValueChange={setInto} options={options.map((c) => ({ value: c.id, label: c.name }))} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!into}>
            {t("categories.merge")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Income and expense categories. A used one is archived, never deleted: its history stays as it was. */
export function Categories() {
  const { t } = useTranslation();
  const { categories, api, reload, manager } = useFinanceContext();
  const { i18n } = useTranslation();
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [dialog, setDialog] = useState<{ edit?: Category; merge?: Category; create?: boolean }>();
  const [showArchived, setShowArchived] = useState(false);
  const act = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  // the server sorts by the stored name; the list is sorted by the name shown, in the language of the app
  const lang = i18n.resolvedLanguage ?? "en";
  const of = categories.filter((c) => c.kind === kind).sort((a, b) => a.name.localeCompare(b.name, lang));
  const live = of.filter((c) => !c.archived);
  const archived = of.filter((c) => c.archived);
  async function run(fn: () => Promise<unknown>) {
    if ((await act.run(fn)) !== undefined) reload();
  }
  async function archive(c: Category) {
    if (await confirm({ message: t(c.systemKey ? "categories.hideConfirm" : "categories.archiveConfirm"), confirmLabel: t(c.systemKey ? "categories.hide" : "categories.archive"), destructive: false })) await run(() => api.archiveCategory(c.id));
  }
  async function del(c: Category) {
    if (await confirm({ message: t("categories.deleteConfirm") })) await run(() => api.deleteCategory(c.id));
  }
  return (
    <>
      {confirmDialog}
      {dialog?.create || dialog?.edit ? <NameDialog kind={kind} category={dialog.edit} onClose={() => setDialog(undefined)} /> : null}
      {dialog?.merge ? <MergeDialog category={dialog.merge} onClose={() => setDialog(undefined)} /> : null}
      <PageTitle
        description={t("categories.hint")}
        actions={
          <>
            {manager ? (
              <Button onClick={() => setDialog({ create: true })} data-testid="new-category">
                <Plus aria-hidden="true" />
                {t("categories.new")}
              </Button>
            ) : null}
          </>
        }
      >
        {t("nav.categories")}
      </PageTitle>
      <Tabs value={kind} onValueChange={(v) => setKind(v as CategoryKind)}>
        <TabsList>
          <TabsTrigger value="expense">{t("form.expense")}</TabsTrigger>
          <TabsTrigger value="income">{t("form.income")}</TabsTrigger>
        </TabsList>
      </Tabs>
      <ErrorAlert error={act.error} />
      <DataTable
        rows={live}
        rowKey={(c) => c.id}
        columns={[
          {
            header: t("categories.name"),
            cell: (c) => (
              <span className="flex items-center gap-2">
                <CategoryIcon category={c} />
                {c.name}
                {c.systemKey ? (
                  <Badge variant="secondary" data-testid="system-badge">
                    {t("categories.system")}
                  </Badge>
                ) : null}
              </span>
            ),
          },
          {
            header: <span className="sr-only">{t("common.actions")}</span>,
            className: "text-right",
            cell: (c) =>
              manager ? (
                <Actions className="flex-nowrap gap-0.5">
                  <Button variant="ghost" size="sm" className={`${ROW_ACTION} ${tone.edit}`} onClick={() => setDialog({ edit: c })}>
                    <ActionLabel icon={Pencil}>{t("common.edit")}</ActionLabel>
                  </Button>
                  {c.protected ? null : (
                    <Button variant="ghost" size="sm" className={`${ROW_ACTION} ${tone.revert}`} onClick={() => setDialog({ merge: c })}>
                      <ActionLabel icon={GitMerge}>{t("categories.merge")}</ActionLabel>
                    </Button>
                  )}
                  {c.protected ? null : (
                    <Button variant="ghost" size="sm" className={ROW_ACTION} onClick={() => void archive(c)}>
                      <ActionLabel icon={Archive}>{t(c.systemKey ? "categories.hide" : "categories.archive")}</ActionLabel>
                    </Button>
                  )}
                  {c.systemKey ? null : (
                    <Button variant="ghost" size="sm" className={`${ROW_ACTION} ${tone.danger}`} onClick={() => void del(c)}>
                      <ActionLabel icon={Trash2}>{t("common.delete")}</ActionLabel>
                    </Button>
                  )}
                </Actions>
              ) : null,
          },
        ]}
      />
      {archived.length > 0 ? (
        <section className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" className="self-start" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
            {t("categories.archivedCount", { count: archived.length })}
          </Button>
          <Collapse>
            {showArchived ? (
              <ul className="divide-y rounded-lg border px-4">
                {archived.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <CategoryIcon category={c} />
                      {c.name} <Badge>{t(c.systemKey ? "categories.hiddenBadge" : "categories.archivedBadge")}</Badge>
                    </span>
                    {manager ? (
                      <Button variant="ghost" size="sm" className={`${ROW_ACTION} ${tone.revert}`} onClick={() => void run(() => api.restoreCategory(c.id))}>
                        <ActionLabel icon={ArchiveRestore}>{t(c.systemKey ? "categories.show" : "common.restore")}</ActionLabel>
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </Collapse>
        </section>
      ) : null}
    </>
  );
}
