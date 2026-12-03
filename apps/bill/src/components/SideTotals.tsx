import { Amount, Progress, progressTone } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import type { Direction, SideTotals as Totals } from "../billApi";

/** The month of one side (to pay or to collect), a block per currency: never added across currencies. */
export function SideTotals({ side, direction }: { side: Totals[]; direction: Direction }) {
  const { t } = useTranslation();
  if (side.length === 0) return <p className="text-sm text-muted-foreground">{t("overview.nothing")}</p>;
  return (
    <div className="flex flex-col gap-4" data-testid={`side-${direction}`}>
      {side.map((s) => {
        const pct = s.total > 0 ? (s.paid / s.total) * 100 : 0;
        return (
          <div key={s.currency} className="flex flex-col gap-2" data-testid={`side-${direction}-${s.currency}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm text-muted-foreground">{t("overview.total", { currency: s.currency, count: s.billCount })}</span>
              <Amount minor={s.total} currency={s.currency} className="font-semibold" />
            </div>
            <Progress value={Math.min(100, pct)} tone={progressTone(pct)} aria-label={t(direction === "receivable" ? "overview.collected" : "overview.paid")} className="h-2" />
            {/* spread out: the first flush left, the last flush right, the middle one with equal space on both sides; each text aligned left */}
            <dl className="flex justify-between gap-4 text-left text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">{direction === "receivable" ? t("overview.collected") : t("overview.paid")}</dt>
                <dd>
                  <Amount minor={s.paid} currency={s.currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("overview.remaining")}</dt>
                <dd>
                  <Amount minor={s.remaining} currency={s.currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("overview.overdue")}</dt>
                <dd className={s.overdue > 0 ? "text-destructive" : undefined}>
                  <Amount minor={s.overdue} currency={s.currency} />
                </dd>
              </div>
            </dl>
          </div>
        );
      })}
    </div>
  );
}
