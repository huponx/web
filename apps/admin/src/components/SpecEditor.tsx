import type { SpecCheck } from "@huponx/integration-client";
import { Button, InlineMessage, SelectField, useAction } from "@huponx/ui-kit";
import { Braces, ListChecks } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useIntegration } from "../integration";
import { INVOICE_TEMPLATE, USAGE_TEMPLATE, errorPlace, formatSpec } from "../specTemplates";
import { ErrorAlert } from "./common";
import { useConfirm } from "./ConfirmDialog";

const TEMPLATES: Record<string, string> = { invoice: INVOICE_TEMPLATE, usage: USAGE_TEMPLATE };

/**
 * The editor of the spec of a provider: line numbers, Tab indents, Format, starting templates, a check by the service
 * (it says what is wrong and where, before anything is saved) and a short reference of what a spec may contain.
 */
export function SpecEditor({ value, onChange, jsonError }: { value: string; onChange: (v: string) => void; jsonError: string }) {
  const { t } = useTranslation();
  const api = useIntegration();
  const { confirm, dialog } = useConfirm();
  const check = useAction();
  const [result, setResult] = useState<SpecCheck>();
  const gutter = useRef<HTMLDivElement>(null);
  const lines = Math.max(1, value.split("\n").length);
  const place = jsonError ? errorPlace(jsonError, value) : undefined;

  // a change of the text makes the last check stale
  const edit = (v: string) => {
    setResult(undefined);
    onChange(v);
  };

  function format() {
    const f = formatSpec(value);
    if (f !== undefined) edit(f);
  }

  async function applyTemplate(key: string) {
    const template = TEMPLATES[key];
    if (!template) return;
    const blank = value.trim() === "" || value.trim() === "{}";
    if (!blank && !(await confirm({ message: t("integrations.templateReplace"), confirmLabel: t("integrations.templateUse") }))) return;
    edit(template);
  }

  async function run() {
    const r = await check.run(() => api.adminValidateSpec(value));
    if (r) setResult(r);
  }

  // Tab inserts two spaces instead of leaving the field (Escape, then Tab, moves on)
  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b } = el;
    edit(`${value.slice(0, a)}  ${value.slice(b)}`);
    requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
  }

  return (
    <div className="flex flex-col gap-2" data-testid="spec-editor">
      {dialog}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label htmlFor="spec-text" className="text-sm font-medium">
          {t("integrations.spec")}
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-52">
            <SelectField
              label={t("integrations.template")}
              value=""
              onValueChange={(k) => void applyTemplate(k)}
              options={[
                { value: "invoice", label: t("integrations.templateInvoice") },
                { value: "usage", label: t("integrations.templateUsage") },
              ]}
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={format} disabled={!!jsonError} data-testid="spec-format">
            <Braces aria-hidden="true" />
            {t("integrations.format")}
          </Button>
          <Button type="button" variant="outline" size="sm" busy={check.busy} onClick={() => void run()} disabled={!!jsonError} data-testid="spec-check">
            <ListChecks aria-hidden="true" />
            {t("integrations.check")}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("integrations.specHint")}</p>
      <div className={`flex overflow-hidden rounded-md border bg-background font-mono text-xs ${jsonError ? "border-destructive" : ""}`}>
        <div ref={gutter} aria-hidden="true" className="max-h-[32rem] min-h-[24rem] select-none overflow-hidden border-r bg-muted/40 px-2 py-2 text-right leading-5 text-muted-foreground" data-testid="spec-gutter">
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className={place?.line === i + 1 ? "font-bold text-destructive" : undefined}>
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          id="spec-text"
          value={value}
          spellCheck={false}
          wrap="off"
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={jsonError ? true : undefined}
          className="max-h-[32rem] min-h-[24rem] w-full flex-1 resize-y overflow-auto bg-transparent px-3 py-2 leading-5 whitespace-pre outline-none"
          rows={Math.min(Math.max(lines + 1, 24), 40)}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={onKeyDown}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
        />
      </div>
      {jsonError ? (
        <InlineMessage tone="error" data-testid="spec-json-error">
          {t("integrations.invalidJson", { message: jsonError })}
          {place ? ` (${t("integrations.errorPlace", { line: place.line, column: place.column })})` : ""}
        </InlineMessage>
      ) : null}
      <ErrorAlert error={check.error} />
      {result ? (
        result.ok ? (
          <InlineMessage tone="success" data-testid="spec-check-ok">
            {t("integrations.checkOk", { datasets: result.datasets.join(", "), kinds: result.kinds.join(", "), fields: result.fields.map((f) => f.key).join(", ") })}
          </InlineMessage>
        ) : (
          <InlineMessage tone="error" data-testid="spec-check-error">
            {t("integrations.checkFailed", { message: result.error })}
          </InlineMessage>
        )
      ) : null}
      <details className="rounded-md border p-3 text-sm" data-testid="spec-reference">
        <summary className="cursor-pointer font-medium">{t("integrations.refTitle")}</summary>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-xs text-muted-foreground">
          {(["category", "hosts", "insecure", "where", "fields", "auth", "datasets", "steps", "vars", "path", "funcs", "kinds"] as const).map((k) => (
            <li key={k}>{t(`integrations.ref.${k}`)}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
