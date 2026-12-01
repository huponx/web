/**
 * The built-in names of the categories every workspace starts with, by language. The one list for every app: the keys are
 * the `systemKey` of finance (`systemCategories` in finance/internal/store/store.go). To add a language: a column here.
 */
export const DEFAULT_CATEGORY_NAMES: Record<string, Record<string, string>> = {
  en: {
    food: "Food", transport: "Transport", home: "Home", bills: "Bills", health: "Health", education: "Education", fun: "Fun",
    transfer_fee: "Transfer fee", loan_interest: "Loan interest", loan_fee: "Loan fee", other: "Other",
    salary: "Salary", interest_received: "Interest received", fees_received: "Fees received", other_income: "Other income",
  },
  vi: {
    food: "Ăn uống", transport: "Di chuyển", home: "Nhà cửa", bills: "Hóa đơn", health: "Sức khỏe", education: "Giáo dục", fun: "Giải trí",
    transfer_fee: "Phí chuyển khoản", loan_interest: "Lãi vay", loan_fee: "Phí vay", other: "Khác",
    salary: "Lương", interest_received: "Lãi nhận được", fees_received: "Phí nhận được", other_income: "Thu nhập khác",
  },
};

/** The built-in translation of a system category for a language; undefined when there is none. */
export function defaultCategoryName(systemKey: string, lang: string): string | undefined {
  return DEFAULT_CATEGORY_NAMES[lang]?.[systemKey];
}

/**
 * The name of a category in a language: the name a user gave for that language, else the built-in translation of a
 * system category, else the stored (default) name. The one rule for every screen of every app.
 */
export function categoryName(c: { names: Record<string, string>; systemKey: string; defaultName: string }, lang: string): string {
  return c.names[lang] || (c.systemKey ? defaultCategoryName(c.systemKey, lang) : undefined) || c.defaultName;
}

/** Every name a category answers to, lowercase: the search of a picker matches any of them. */
export function categoryNames(c: { name: string; defaultName: string; names: Record<string, string> }): string[] {
  return [c.name, c.defaultName, ...Object.values(c.names)].map((n) => n.toLowerCase());
}
