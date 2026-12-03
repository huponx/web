import { Actions, Amount, Badge, Button, Card, CardContent, ErrorAlert, Label, Loading, newKey, PageTitle, Switch, tone, useAction, useConfirm, useLoad, useToast } from "@huponx/ui-kit";
import { ListOrdered, Pause, Pencil, Play, Plus, Square } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { Template } from "../billApi";
import { TemplateForm } from "../components/TemplateForm";
import { useBill } from "../context";
import { percentText } from "../lib/discount";
import { recurrenceText } from "../lib/recurrence";
import { useConfirmLabels } from "../lib/useConfirmLabels";

function TemplateCard({ template: x, onChanged, onEdit }: { template: Template; onChanged: () => void; onEdit: (t: Template) => void }) {
  const { t } = useTranslation();
  const { api, workspace, canTemplate, lang, money, categoryName } = useBill();
  const toast = useToast();
  const act = useAction();
  const { confirm, dialog } = useConfirm(useConfirmLabels());
  const canAct = canTemplate && x.canWrite && x.status !== "ended";
  const day = (v: string) => new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(`${v}T00:00:00`));
  async function change(run: () => Promise<unknown>, message: string) {
    if ((await act.run(() => run().then(() => true))) !== undefined) {
      toast.show(message);
      onChanged();
    }
  }
  async function end() {
    if (await confirm({ message: t("recurring.endConfirm", { name: x.name }), confirmLabel: t("recurring.end") })) await change(() => api.endTemplate(x.id, x.version, newKey()), t("recurring.ended"));
  }
  return (
    <Card data-testid="template-card" data-status={x.status}>
      <CardContent className="flex flex-col gap-3">
        <ErrorAlert error={act.error} />
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2 font-medium">
              <span className="min-w-0 basis-full break-words sm:basis-auto">{x.name}</span>
              <Badge variant="secondary">{t(`direction.${x.direction}`)}</Badge>
              <Badge variant={x.status === "active" ? "success" : x.status === "paused" ? "warning" : "secondary"}>{t(`templateStatus.${x.status}`)}</Badge>
              {x.visibility === "personal" ? <Badge variant="secondary">{t("visibility.personal")}</Badge> : null}
            </span>
            <span className="text-sm text-muted-foreground">{recurrenceText(t, lang, x.recurrence)}</span>
            {x.items.length > 0 ? <span className="text-xs text-muted-foreground">{t("recurring.itemCount", { count: x.items.length })}</span> : null}
            <span className="text-xs text-muted-foreground">{[x.counterparty, x.financeCategoryId ? categoryName(x.financeCategoryId) : "", x.endOn ? t("recurring.until", { date: day(x.endOn) }) : ""].filter(Boolean).join(" · ")}</span>
            {x.defaultDiscount ? (
              <span className="text-xs text-muted-foreground">{t("recurring.defaultDiscount", { value: x.defaultDiscount.kind === "percent" ? `${percentText(x.defaultDiscount.value)}%` : money(x.defaultDiscount.value, x.currency) })}</span>
            ) : null}
            {x.generatedThrough ? <span className="text-xs text-muted-foreground">{t("recurring.generatedThrough", { date: day(x.generatedThrough) })}</span> : null}
          </div>
          <Amount minor={x.amount} currency={x.currency} kind={x.direction === "receivable" ? "in" : "out"} className="shrink-0 font-semibold" />
        </div>
        <Actions className="justify-end">
          <Button asChild size="sm" variant="outline">
            <Link to={`/w/${workspace.id}/bills?template=${x.id}`} aria-label={t("recurring.periods")} title={t("recurring.periods")}>
              <ListOrdered aria-hidden="true" />
              <span className="hidden sm:inline">{t("recurring.periods")}</span>
            </Link>
          </Button>
          {canAct ? (
            <>
              <Button size="sm" variant="outline" className={tone.edit} onClick={() => onEdit(x)} aria-label={t("recurring.editFor", { name: x.name })}>
                <Pencil aria-hidden="true" />
                <span className="hidden sm:inline">{t("recurring.edit")}</span>
              </Button>
              {x.status === "active" ? (
                <Button size="sm" variant="outline" busy={act.busy} onClick={() => void change(() => api.pauseTemplate(x.id, x.version, newKey()), t("recurring.paused"))} aria-label={t("recurring.pauseFor", { name: x.name })}>
                  <Pause aria-hidden="true" />
                  <span className="hidden sm:inline">{t("recurring.pause")}</span>
                </Button>
              ) : (
                <Button size="sm" variant="outline" busy={act.busy} onClick={() => void change(() => api.resumeTemplate(x.id, x.version, newKey()), t("recurring.resumed"))} aria-label={t("recurring.resumeFor", { name: x.name })}>
                  <Play aria-hidden="true" />
                  <span className="hidden sm:inline">{t("recurring.resume")}</span>
                </Button>
              )}
              <Button size="sm" variant="outline" className={tone.danger} busy={act.busy} onClick={() => void end()} aria-label={t("recurring.endFor", { name: x.name })}>
                <Square aria-hidden="true" />
                <span className="hidden sm:inline">{t("recurring.end")}</span>
              </Button>
            </>
          ) : null}
        </Actions>
        {dialog}
      </CardContent>
    </Card>
  );
}

/** The recurring templates that make a bill each period. */
export function Recurring() {
  const { t } = useTranslation();
  const { api, canTemplate, tick, reload } = useBill();
  const r = useLoad(() => api.templates(), [api, tick]);
  const [editing, setEditing] = useState<Template | "new">();
  const order = { active: 0, paused: 1, ended: 2 } as const;
  const [showEnded, setShowEnded] = useState(false);
  const endedId = useId();
  const all = r.data ?? [];
  const endedCount = all.filter((x) => x.status === "ended").length;
  const list = all.filter((x) => showEnded || x.status !== "ended").sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  return (
    <>
      <PageTitle
        actions={
          canTemplate ? (
            <Button onClick={() => setEditing("new")}>
              <Plus aria-hidden="true" />
              {t("recurring.new")}
            </Button>
          ) : undefined
        }
        description={t("recurring.hint")}
      >
        {t("nav.recurring")}
      </PageTitle>
      {endedCount > 0 ? (
        <div className="flex items-center justify-end gap-2">
          <Switch id={endedId} checked={showEnded} onCheckedChange={setShowEnded} />
          <Label htmlFor={endedId}>{t("recurring.showEnded", { count: endedCount })}</Label>
        </div>
      ) : null}
      {r.loading ? <Loading /> : <ErrorAlert error={r.error} />}
      {r.data && list.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{t("recurring.empty")}</p> : null}
      <div className="grid gap-4 lg:grid-cols-2" data-testid="templates">
        {list.map((x) => (
          <TemplateCard key={x.id} template={x} onChanged={reload} onEdit={setEditing} />
        ))}
      </div>
      {editing ? <TemplateForm template={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} onDone={reload} /> : null}
    </>
  );
}
