import { Actions, Button, ErrorAlert, MoneyField, newKey, ResponsiveDialog, SelectField, TextField, ToggleGroup, ToggleGroupItem, useAction, useToast } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { AdjustChange, Adjustment, Bill, SetAmountType } from "../billApi";
import { useBill } from "../context";
import { parsePercent, percentText, previewAdjust } from "../lib/discount";
import { Preview } from "./Preview";

type Mode = "set_amount" | "discount_percent" | "discount_fixed";
const MODES: Mode[] = ["discount_percent", "discount_fixed", "set_amount"];
const SET_TYPES: SetAmountType[] = ["actual_billed", "surcharge", "waiver", "correction"];

/**
 * Changes what is owed on a bill: the actual amount, a surcharge, a waiver, a correction, or a bill-level discount (a percent or a
 * fixed amount). The preview is computed here for display only; the server computes the real numbers. With `replaces` the old
 * bill-level discount is reversed and the new one applied in one step.
 */
export function AdjustDialog({ bill, replaces, onClose, onDone }: { bill: Bill; replaces?: Adjustment; onClose: () => void; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, money } = useBill();
  const toast = useToast();
  const act = useAction();
  const [mode, setMode] = useState<Mode>(replaces?.type === "discount_fixed" ? "discount_fixed" : replaces?.type === "surcharge" ? "set_amount" : "discount_percent");
  const [setType, setSetType] = useState<SetAmountType>(replaces?.type === "surcharge" ? "surcharge" : "actual_billed");
  const [newAmount, setNewAmount] = useState<number | null>(null);
  const [percent, setPercent] = useState(replaces?.type === "discount_percent" ? percentText(replaces.percentBp) : "");
  const [fixed, setFixed] = useState<number | null>(replaces?.type === "discount_fixed" ? -replaces.delta : null);
  const [reason, setReason] = useState("");
  const [key] = useState(newKey);
  // what operations in flight hold: remaining = amount - paid - held
  const held = Math.max(0, bill.amount - bill.paid - bill.remaining);
  // replacing reverses the old adjustment first: the base is what the obligation is once it is back
  const base = replaces ? bill.amount - replaces.delta : bill.amount;
  const bp = parsePercent(percent);
  const change: AdjustChange | undefined =
    mode === "discount_percent"
      ? bp
        ? { kind: "discount_percent", percentBp: bp }
        : undefined
      : mode === "discount_fixed"
        ? fixed
          ? { kind: "discount_fixed", amount: fixed }
          : undefined
        : setType === "waiver" || newAmount !== null
          ? { kind: "set_amount", type: setType, newAmount: newAmount ?? 0 }
          : undefined;
  const preview = previewAdjust(base, bill.paid, held, change);
  const invalid = !change || !!preview.problem || !reason.trim();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invalid || !change) return;
    const r = await act.run(() => api.adjustBill(bill.id, bill.version, key, reason.trim(), change, replaces?.id));
    if (r) {
      toast.show(t("adjust.saved"));
      onDone();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={replaces ? t("adjust.changeTitle") : t("adjust.title")} description={replaces ? t("adjust.changeHint") : t("adjust.hint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as Mode)} aria-label={t("adjust.mode")} className="w-full sm:w-fit">
          {MODES.map((m) => (
            <ToggleGroupItem key={m} value={m} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
              {t(`adjust.mode_${m}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {mode === "set_amount" ? (
          <>
            <SelectField label={t("adjust.type")} value={setType} onValueChange={(v) => setSetType(v as SetAmountType)} options={SET_TYPES.map((x) => ({ value: x, label: t(`adjustmentType.${x}`) }))} />
            {setType === "waiver" ? null : <MoneyField label={t("adjust.newAmount")} value={newAmount} onValueChange={setNewAmount} currency={bill.currency} shorthand locale={i18n.resolvedLanguage} invalidMessage={t("common.invalidAmount")} />}
          </>
        ) : null}
        {mode === "discount_percent" ? (
          <TextField
            label={t("discount.percent")}
            hint={t("discount.percentHint")}
            inputMode="decimal"
            autoComplete="off"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            error={percent !== "" && bp === null ? t("discount.percentInvalid") : undefined}
          />
        ) : null}
        {mode === "discount_fixed" ? <MoneyField label={t("discount.fixedAmount")} value={fixed} onValueChange={setFixed} currency={bill.currency} shorthand locale={i18n.resolvedLanguage} invalidMessage={t("common.invalidAmount")} /> : null}
        <Preview
          rows={[
            { label: t("adjust.previewOld"), value: money(base, bill.currency) },
            { label: t("adjust.previewNew"), value: money(preview.newAmount, bill.currency), strong: true },
            { label: t("adjust.previewDelta"), value: `${preview.delta > 0 ? "+" : ""}${money(preview.delta, bill.currency)}` },
            { label: t("adjust.previewRemaining"), value: money(Math.max(0, preview.remainingAfter), bill.currency) },
          ]}
          problem={change ? preview.problem : undefined}
        />
        <TextField label={t("common.reason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={invalid}>
            {t("adjust.submit")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
