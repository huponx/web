import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { InlineMessage } from "@huponx/ui-kit";
import type { PreviewProblem } from "../lib/discount";

/** The numbers a dialog shows before anything is sent (display only: the server computes the real ones). */
export function Preview({ rows, problem, testId = "preview" }: { rows: { label: string; value: ReactNode; strong?: boolean }[]; problem?: PreviewProblem; testId?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3" data-testid={testId}>
      <span className="text-xs font-medium text-muted-foreground">{t("preview.title")}</span>
      <dl className="flex flex-col gap-1 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-4">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className={r.strong ? "font-semibold tabular-nums" : "tabular-nums"}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {problem ? <InlineMessage tone="error">{t(`preview.${problem}`)}</InlineMessage> : null}
    </div>
  );
}
