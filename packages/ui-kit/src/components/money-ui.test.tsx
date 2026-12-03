import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Home, Plus, Wallet } from "lucide-react";
import { forwardRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AppShell } from "../shell/AppShell";
import { BottomNav } from "../shell/BottomNav";
import type { ShellLabels, ShellLinkProps } from "../shell/types";
import { MoneyField, MoneyKeyboardProvider } from "./money-field";
import { MonthStepper, shiftMonth } from "./month-stepper";
import { ResponsiveDialog } from "./responsive-dialog";
import { WorkspaceSwitcher } from "./workspace-switcher";
import { TooltipProvider } from "./ui/tooltip";

const Link = forwardRef<HTMLAnchorElement, ShellLinkProps>(function Link({ to, end: _e, className, children, ...rest }, ref) {
  const cls = typeof className === "function" ? className({ isActive: to === "/" }) : className;
  return (
    <a ref={ref} href={to} className={cls} {...rest}>
      {children}
    </a>
  );
});

describe("MonthStepper", () => {
  it("opens a picker to choose a month and a year directly", async () => {
    const change = vi.fn();
    render(<MonthStepper value="2026-11" onChange={change} max="2027-03" locale="en" labels={{ previous: "Previous", next: "Next" }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "November 2026" }));
    await user.click(await screen.findByRole("button", { name: "2025" }));
    await user.click(screen.getByRole("button", { name: "Mar" }));
    expect(change).toHaveBeenCalledWith("2025-03");
  });
  it("moves by a month, across a year, and stops at the limits", async () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    const change = vi.fn();
    render(<MonthStepper value="2026-11" onChange={change} max="2026-11" locale="en" labels={{ previous: "Previous", next: "Next" }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(change).toHaveBeenCalledWith("2026-10");
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("November 2026")).toBeTruthy();
  });

  it("moves with the arrow keys while it has the focus", async () => {
    const change = vi.fn();
    render(<MonthStepper value="2026-11" onChange={change} locale="en" labels={{ previous: "Previous", next: "Next" }} />);
    const user = userEvent.setup();
    screen.getByRole("button", { name: "Next" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(change).toHaveBeenLastCalledWith("2026-10");
    await user.keyboard("{ArrowRight}");
    expect(change).toHaveBeenLastCalledWith("2026-12");
  });
});

function Money({ currency = "VND", shorthand = true, keyboard }: { currency?: string; shorthand?: boolean; keyboard?: "numeric" | "text" }) {
  const [v, setV] = useState<number | null>(null);
  return (
    <>
      <MoneyField label="Amount" value={v} onValueChange={setV} currency={currency} shorthand={shorthand} keyboard={keyboard} locale="en" />
      <output data-testid="minor">{v === null ? "null" : v}</output>
    </>
  );
}

describe("MoneyField", () => {
  it("reads the shorthand into minor units and groups the amount when it is left", async () => {
    render(<Money />);
    const user = userEvent.setup();
    const input = screen.getByLabelText("Amount") as HTMLInputElement;
    await user.type(input, "1.5tr");
    expect(screen.getByTestId("minor").textContent).toBe("1500000");
    await user.tab();
    expect(input.value).toBe("1,500,000");
    expect(input.inputMode).toBe("numeric");
  });
  it("uses the cents of the currency and a decimal keypad", async () => {
    render(<Money currency="USD" />);
    const user = userEvent.setup();
    const input = screen.getByLabelText("Amount") as HTMLInputElement;
    await user.type(input, "12.5");
    expect(screen.getByTestId("minor").textContent).toBe("1250");
    expect(input.inputMode).toBe("decimal");
  });
  it("takes the keyboard of the context, and a field can override it", () => {
    const { rerender } = render(
      <MoneyKeyboardProvider value="text">
        <Money />
      </MoneyKeyboardProvider>,
    );
    expect((screen.getByLabelText("Amount") as HTMLInputElement).inputMode).toBe("text");
    rerender(
      <MoneyKeyboardProvider value="text">
        <Money currency="USD" />
      </MoneyKeyboardProvider>,
    );
    expect((screen.getByLabelText("Amount") as HTMLInputElement).inputMode).toBe("text");
    rerender(
      <MoneyKeyboardProvider value="text">
        <Money keyboard="numeric" />
      </MoneyKeyboardProvider>,
    );
    expect((screen.getByLabelText("Amount") as HTMLInputElement).inputMode).toBe("numeric");
  });
  it("says so when the text is not an amount, and empties to null", async () => {
    render(<Money />);
    const user = userEvent.setup();
    const input = screen.getByLabelText("Amount");
    await user.type(input, "abc");
    expect(screen.getByText("Enter an amount.")).toBeTruthy();
    await user.clear(input);
    expect(screen.getByTestId("minor").textContent).toBe("null");
  });
});

describe("BottomNav", () => {
  it("shows the destinations around a raised action", async () => {
    const add = vi.fn();
    render(
      <BottomNav
        label="Main"
        link={Link}
        items={[
          { to: "/", label: "Home", icon: Home, end: true },
          { to: "/wallet", label: "Wallet", icon: Wallet },
        ]}
        action={{ label: "Add", icon: Plus, onClick: add }}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Home", "Wallet"]);
    await userEvent.setup().click(within(nav).getByRole("button", { name: "Add" }));
    expect(add).toHaveBeenCalledTimes(1);
  });
});

describe("WorkspaceSwitcher", () => {
  const labels = { switch: "Switch workspace", personal: "Personal", families: "Families", create: "New family" };
  const list = [
    { id: "p", kind: "personal" as const, name: "Personal" },
    { id: "f1", kind: "family" as const, name: "Home" },
  ];
  it("lists the personal workspace and the families, marks the active one and switches", async () => {
    const select = vi.fn();
    const create = vi.fn();
    render(
      <TooltipProvider>
        <WorkspaceSwitcher workspaces={list} activeId="p" onSelect={select} onCreate={create} labels={labels} />
      </TooltipProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Switch workspace: Personal/ }));
    expect(await screen.findByText("Families")).toBeTruthy();
    await user.click(screen.getByTestId("workspace-f1"));
    expect(select).toHaveBeenCalledWith("f1");
    await user.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await user.click(await screen.findByTestId("workspace-create"));
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("shows only the icon when the sidebar is collapsed", () => {
    render(
      <TooltipProvider>
        <WorkspaceSwitcher workspaces={list} activeId="f1" onSelect={() => undefined} labels={labels} collapsed />
      </TooltipProvider>,
    );
    expect(screen.getByTestId("workspace-switcher").textContent).toBe("");
  });
});

describe("ResponsiveDialog", () => {
  it("is a dialog with a title, the content and a close button", async () => {
    const close = vi.fn();
    render(
      <ResponsiveDialog open onOpenChange={close} title="Quick add" description="Record a transaction">
        <p>form</p>
      </ResponsiveDialog>,
    );
    expect(screen.getByRole("dialog", { name: "Quick add" })).toBeTruthy();
    expect(screen.getByText("form")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Close" }));
    expect(close).toHaveBeenCalledWith(false);
  });
});

describe("AppShell sidebarTop and bottomBar", () => {
  const labels: ShellLabels = {
    navigation: "Main",
    collapse: "Collapse",
    expand: "Expand",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    breadcrumb: "Breadcrumb",
    theme: { group: "Theme", light: "Light", dark: "Dark", system: "System" },
  };
  function shell(props: { sidebarTop?: Parameters<typeof AppShell>[0]["sidebarTop"]; bottomBar?: React.ReactNode }) {
    return render(
      <ThemeProvider>
        <AppShell brand="Money" items={[{ to: "/", label: "Home", icon: Home, end: true }]} breadcrumbs={[{ label: "Home" }]} link={Link} labels={labels} userMenu={<span>menu</span>} {...props}>
          <p>page</p>
        </AppShell>
      </ThemeProvider>,
    );
  }
  it("renders the node under the brand and the bar at the bottom", () => {
    shell({ sidebarTop: <div data-testid="top">switcher</div>, bottomBar: <div data-testid="bar">bar</div> });
    expect(screen.getByTestId("sidebar").contains(screen.getByTestId("top"))).toBe(true);
    expect(screen.getByTestId("bar")).toBeTruthy();
  });
  it("gives a function whether the sidebar is collapsed", async () => {
    shell({ sidebarTop: ({ collapsed }) => <div data-testid="top">{collapsed ? "icon" : "full"}</div> });
    expect(screen.getByTestId("top").textContent).toBe("full");
    await userEvent.setup().click(screen.getByTestId("sidebar-toggle"));
    expect(screen.getByTestId("top").textContent).toBe("icon");
  });
  it("does not change an app that passes neither", () => {
    shell({});
    expect(screen.queryByTestId("top")).toBeNull();
    expect(screen.getByText("page")).toBeTruthy();
  });
});
