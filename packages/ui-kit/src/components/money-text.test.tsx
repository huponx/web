import { render, screen } from "@testing-library/react";
import { Amount, MoneyFormatProvider, PerCurrency } from "./money-text";

describe("Amount", () => {
  it("writes the amount in the currency and language of the provider, with a sign for in and out", () => {
    render(
      <MoneyFormatProvider locale="en" currency="USD">
        <Amount minor={12345} kind="in" />
        <Amount minor={500} kind="out" />
        <Amount minor={100} currency="VND" />
      </MoneyFormatProvider>,
    );
    expect(screen.getByText("+$123.45")).toBeTruthy();
    expect(screen.getByText("−$5.00")).toBeTruthy();
    expect(screen.getByText(/₫100/)).toBeTruthy(); // its own currency wins
  });

  it("needs a currency from somewhere", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Amount minor={1} />)).toThrow(/needs a currency/);
    spy.mockRestore();
  });
});

describe("PerCurrency", () => {
  it("lists every currency, the default first, and never sums them", () => {
    const { container } = render(
      <MoneyFormatProvider locale="en" currency="VND">
        <PerCurrency
          list={[
            { currency: "USD", amount: 100 },
            { currency: "VND", amount: 5000 },
            { currency: "EUR", amount: 200 },
          ]}
        />
      </MoneyFormatProvider>,
    );
    const lines = [...container.querySelectorAll("span > span")].map((s) => s.textContent);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("₫");
    expect(lines[1]).toContain("€");
    expect(lines[2]).toContain("$");
  });

  it("shows a zero of the default currency when there is nothing", () => {
    render(
      <MoneyFormatProvider locale="en" currency="VND">
        <PerCurrency list={[]} />
      </MoneyFormatProvider>,
    );
    expect(screen.getByText(/₫0/)).toBeTruthy();
  });
});
