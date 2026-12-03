import { methodOfAccount } from "./paymentMethod";

describe("methodOfAccount", () => {
  it.each([
    ["cash", "cash"],
    ["bank", "bank_transfer"],
    ["credit_card", "card"],
    ["ewallet", "ewallet"],
    ["savings", "other"],
    ["other", "other"],
    [undefined, "cash"],
  ] as const)("a %s account is paid by %s", (type, want) => {
    expect(methodOfAccount(type)).toBe(want);
  });
});
