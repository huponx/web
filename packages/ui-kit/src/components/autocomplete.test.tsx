import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Autocomplete, MultiAutocomplete } from "./autocomplete";
import type { AutocompleteOption } from "./autocomplete";

const PEOPLE: AutocompleteOption[] = [
  { value: "u1", label: "Ann", description: "ann@example.com" },
  { value: "u2", label: "Bob", description: "bob@example.com" },
];
const find = vi.fn(async (q: string) => PEOPLE.filter((p) => p.label.toLowerCase().includes(q.toLowerCase())));

function One() {
  const [v, setV] = useState<AutocompleteOption | null>(null);
  return (
    <>
      <Autocomplete label="User" value={v} onChange={setV} search={find} debounceMs={0} />
      <output data-testid="chosen">{v?.value ?? ""}</output>
    </>
  );
}

function Many() {
  const [v, setV] = useState<AutocompleteOption[]>([]);
  return (
    <>
      <MultiAutocomplete label="Users" value={v} onChange={setV} search={find} debounceMs={0} />
      <output data-testid="chosen">{v.map((o) => o.value).join(",")}</output>
    </>
  );
}

describe("Autocomplete", () => {
  it("suggests while typing and stores the chosen option", async () => {
    render(<One />);
    await userEvent.type(screen.getByRole("combobox", { name: "User" }), "bo");
    await userEvent.click(await screen.findByRole("option", { name: /Bob/ }));
    expect(screen.getByTestId("chosen")).toHaveTextContent("u2");
    expect(screen.getByRole("combobox", { name: "User" })).toHaveValue("Bob");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("chooses with the arrow keys and Enter, and clears", async () => {
    render(<One />);
    await userEvent.click(screen.getByRole("combobox", { name: "User" }));
    await screen.findByRole("option", { name: /Ann/ });
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByTestId("chosen")).toHaveTextContent("u2");
    await userEvent.click(screen.getByRole("button", { name: "Clear User" }));
    expect(screen.getByTestId("chosen")).toHaveTextContent("");
  });

  it("says when nothing matches", async () => {
    render(<One />);
    await userEvent.type(screen.getByRole("combobox", { name: "User" }), "zzz");
    expect(await screen.findByText("Nothing to show.")).toBeInTheDocument();
  });
});

describe("MultiAutocomplete", () => {
  it("collects chips, no longer offers a chosen one, and removes", async () => {
    render(<Many />);
    const box = screen.getByRole("combobox", { name: "Users" });
    await userEvent.click(box);
    await userEvent.click(await screen.findByRole("option", { name: /Ann/ }));
    await waitFor(() => expect(screen.queryByRole("option", { name: /Ann/ })).toBeNull());
    await userEvent.click(await screen.findByRole("option", { name: /Bob/ }));
    expect(screen.getByTestId("chosen")).toHaveTextContent("u1,u2");
    await userEvent.click(screen.getByRole("button", { name: "Remove Ann" }));
    expect(screen.getByTestId("chosen")).toHaveTextContent("u2");
    await userEvent.type(box, "{Backspace}");
    expect(screen.getByTestId("chosen")).toHaveTextContent("");
  });
});
