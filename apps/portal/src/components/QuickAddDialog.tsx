import { Button, CategoryIcon, categoryName, cn, ErrorAlert, formatMoney, MoneyField, ResponsiveDialog, SelectField, Skeleton, TextField, ToggleGroup, ToggleGroupItem, useAction, InlineMessage } from "@huponx/ui-kit";
import { Check, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useFinance } from "../api";
import type { QuickAccount, QuickAdd, QuickCategory } from "../api";

type Kind = "expense" | "income";

/** How many chips the form shows (few, so the popup does not scroll); the server orders the categories by use, the rest are in the picker. */
const CHIP_LIMIT = 6;

const chip = (on: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
    on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
  );

/** The full list with a search box, for a workspace with many categories. */
function CategoryPicker({ categories, value, label, onPick, onClose }: { categories: QuickCategory[]; value: string; label: (c: QuickCategory) => string; onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? categories.filter((c) => [label(c), c.name, ...Object.values(c.names)].some((x) => x.toLowerCase().includes(n))) : categories;
  }, [categories, q, label]);
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("home.finance.quick.chooseCategory")}>
      <TextField label={t("home.finance.quick.searchCategories")} hideLabel type="search" placeholder={t("home.finance.quick.searchCategories")} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <ul className="-mx-2 flex max-h-[50dvh] flex-col gap-0.5 overflow-y-auto" data-testid="category-list">
        {shown.length === 0 ? <li className="px-2 py-6 text-center text-sm text-muted-foreground">{t("home.finance.quick.noCategoryMatch")}</li> : null}
        {shown.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => {
                onPick(c.id);
                onClose();
              }}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <CategoryIcon category={c} />
              <span className="flex-1 truncate">{label(c)}</span>
              {c.id === value ? <Check className="size-4 text-success" aria-hidden="true" /> : null}
            </button>
          </li>
        ))}
      </ul>
    </ResponsiveDialog>
  );
}

/** One tap on a chip for the few categories in use; "More" opens the whole list with a search. The chosen one is always visible. */
function CategoryChips({ categories, value, onChange, label, error }: { categories: QuickCategory[]; value: string; onChange: (id: string) => void; label: (c: QuickCategory) => string; error?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const overflow = categories.length > CHIP_LIMIT;
  let visible = overflow ? categories.slice(0, CHIP_LIMIT) : categories;
  const chosen = categories.find((c) => c.id === value);
  // a category chosen from the full list that is not among the first chips takes the place of the last chip
  if (overflow && chosen && !visible.some((c) => c.id === value)) visible = [...visible.slice(0, CHIP_LIMIT - 1), chosen];
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{t("home.finance.quick.category")}</span>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("home.finance.quick.category")}>
        {visible.map((c) => (
          <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(value === c.id ? "" : c.id)} className={chip(value === c.id)}>
            <CategoryIcon category={c} className={value === c.id ? "bg-primary-foreground" : undefined} />
            {label(c)}
          </button>
        ))}
        {overflow ? (
          <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setOpen(true)} data-testid="more-categories">
            <Search aria-hidden="true" />
            {t("home.finance.quick.moreCategories", { count: categories.length - CHIP_LIMIT })}
          </Button>
        ) : null}
      </div>
      {error ? (
        <InlineMessage tone="error" size="sm">
          {error}
        </InlineMessage>
      ) : null}
      {open ? <CategoryPicker categories={categories} value={value} label={label} onPick={onChange} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`);

/**
 * The short form of a new expense or income in the panel of Money: the kind, the amount (45k, 1.5tr), the category, the
 * account and a note. The date is today; anything else (split, another date, who paid) is in `moreUrl`, the full form of Money.
 */
export function QuickAddDialog({ workspaceId, moreUrl, open, onOpenChange, onSaved }: { workspaceId: string; moreUrl: string; open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const finance = useFinance();
  const act = useAction();
  const lang = i18n.resolvedLanguage ?? "en";
  const [data, setData] = useState<QuickAdd>();
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<Kind>("expense");
  const [amount, setAmount] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [note, setNote] = useState("");
  // a mistake is written under the field it is about
  const [problem, setProblem] = useState<{ field: "amount" | "account" | "category"; message: string } | null>(null);
  const at = (f: "amount" | "account" | "category") => (problem?.field === f ? problem.message : undefined);
  // the same request keeps its key, so a retry after a timeout writes once
  const key = useRef(newKey());

  useEffect(() => {
    if (!open) return;
    let live = true;
    setData(undefined);
    setFailed(false);
    finance
      .quickAdd(workspaceId)
      .then((d) => {
        if (!live) return;
        setData(d);
        setAccountId((d.accounts.find((a) => a.lastUsed) ?? d.accounts[0])?.id ?? "");
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, workspaceId, finance]);

  // a credit card takes no income
  const accounts = useMemo(() => (data?.accounts ?? []).filter((a) => kind === "expense" || !a.liability), [data, kind]);
  useEffect(() => {
    if (accounts.length && !accounts.some((a) => a.id === accountId)) setAccountId(accounts[0]!.id);
  }, [accounts, accountId]);
  useEffect(() => setCategoryId(""), [kind]);
  // changing what the mistake is about takes the message away
  useEffect(() => setProblem(null), [kind, amount, categoryId, accountId]);

  const account = accounts.find((a) => a.id === accountId);
  const currency = account?.currency ?? data?.currency ?? "VND";
  const label = (c: QuickCategory) => categoryName({ names: c.names, systemNames: c.systemNames, systemKey: c.systemKey, defaultName: c.name }, lang);
  const balance = (a: QuickAccount) => (!a.liability ? formatMoney(a.balance, a.currency, lang) : t(a.balance < 0 ? "home.finance.quick.credit" : "home.finance.quick.owed", { amount: formatMoney(Math.abs(a.balance), a.currency, lang) }));
  const categories = (kind === "income" ? data?.income : data?.expense) ?? [];

  async function save(e: FormEvent) {
    e.preventDefault();
    if (amount === null || amount <= 0) return setProblem({ field: "amount", message: t("home.finance.quick.amountRequired") });
    if (!accountId) return setProblem({ field: "account", message: t("home.finance.quick.accountRequired") });
    if (!categoryId) return setProblem({ field: "category", message: t("home.finance.quick.categoryRequired") });
    setProblem(null);
    const ok = await act.run(() => finance.createTransaction(workspaceId, { key: key.current, type: kind, accountId, amount, date: today(), note: note.trim(), categoryId }).then(() => true));
    if (!ok) return;
    key.current = newKey();
    setAmount(null);
    setNote("");
    setCategoryId("");
    onSaved();
    onOpenChange(false);
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={t("home.finance.add")}>
      {failed ? (
        <p className="text-sm text-muted-foreground" data-testid="quick-unavailable">
          {t("home.finance.unavailable")}
        </p>
      ) : !data ? (
        <Skeleton className="h-40 w-full" />
      ) : data.accounts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("home.finance.quick.noAccount")}</p>
      ) : (
        <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4" noValidate data-testid="quick-add-form">
          <ToggleGroup type="single" value={kind} onValueChange={(v) => v && setKind(v as Kind)} aria-label={t("home.finance.quick.kind")} className="w-full sm:w-auto sm:self-start">
            {(["expense", "income"] as const).map((k) => (
              <ToggleGroupItem key={k} value={k} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
                {t(`home.finance.quick.${k}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <MoneyField label={t("home.finance.quick.amount")} value={amount} onValueChange={setAmount} currency={currency} shorthand locale={lang} invalidMessage={t("home.finance.quick.amountInvalid")} error={at("amount")} />
          <CategoryChips categories={categories} value={categoryId} onChange={setCategoryId} label={label} error={at("category")} />
          <SelectField label={t("home.finance.quick.account")} value={accountId} onValueChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name, detail: balance(a) }))} error={at("account")} />
          <TextField label={t("home.finance.quick.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <ErrorAlert error={act.error} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button asChild variant="outline">
              <a href={moreUrl}>{t("home.finance.quick.more")}</a>
            </Button>
            <Button type="submit" disabled={act.busy}>
              {t("home.finance.quick.save")}
            </Button>
          </div>
        </form>
      )}
    </ResponsiveDialog>
  );
}
