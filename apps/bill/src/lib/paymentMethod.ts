import type { AccountType } from "@huponx/finance-client";

/** How a payment is made, as the bill app offers it. */
export const METHODS = ["cash", "bank_transfer", "card", "ewallet", "other"] as const;
export type Method = (typeof METHODS)[number];

/**
 * The method that goes with a Finance account, so choosing a bank account does not leave "cash" in the form: cash is
 * cash, a bank account is a transfer, a credit card is a card, an e-wallet is an e-wallet. A savings or any other
 * account says nothing about how the money moved. No account (not linked) is the default, cash.
 */
export function methodOfAccount(type: AccountType | undefined): Method {
  switch (type) {
    case "bank":
      return "bank_transfer";
    case "credit_card":
      return "card";
    case "ewallet":
      return "ewallet";
    case "savings":
    case "other":
      return "other";
    default:
      return "cash";
  }
}
