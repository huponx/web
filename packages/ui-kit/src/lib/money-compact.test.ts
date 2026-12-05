import { formatCompactMoneyWithCurrency as f } from "./money";

const nb = (s: string) => s.replace(/\s/g, " ");

describe("formatCompactMoneyWithCurrency", () => {
  it("writes vi without the space before the unit", () => {
    expect(nb(f(805825, "VND", "vi"))).toBe("805,8N ₫");
    expect(nb(f(1_200_000, "VND", "vi"))).toBe("1,2Tr ₫");
    expect(nb(f(2_500_000_000, "VND", "vi"))).toBe("2,5T ₫");
  });
  it("keeps an amount under a thousand whole, and zero", () => {
    expect(nb(f(999, "VND", "vi"))).toBe("999 ₫");
    expect(nb(f(0, "VND", "vi"))).toBe("0 ₫");
  });
  it("keeps the sign", () => {
    expect(nb(f(-805825, "VND", "vi"))).toContain("-805,8N");
  });
  it("writes en with the symbol first", () => {
    expect(f(805825, "VND", "en")).toBe("₫805.8K");
    expect(f(120000, "USD", "en")).toBe("$1.2K");
  });
});
