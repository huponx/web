import { describe, expect, it, vi } from "vitest";
import { account, category, listAccounts, listCategories } from "./finance";

describe("finance-client", () => {
  it("maps an account from protojson", () => {
    const a = account({ id: "a1", name: "Cash", type: "ACCOUNT_TYPE_CREDIT_CARD", visibility: "ACCOUNT_VISIBILITY_SHARED", balanceMinor: "1500", availableMinor: "-3", version: "7" });
    expect(a).toMatchObject({ id: "a1", type: "credit_card", visibility: "shared", balance: 1500, available: -3, version: "7", currency: "VND", archived: false });
  });

  it("maps a category from protojson", () => {
    const c = category({ id: "c1", kind: "CATEGORY_KIND_EXPENSE", name: "Food", systemKey: "food" });
    expect(c).toMatchObject({ id: "c1", kind: "expense", name: "Food", defaultName: "Food", systemKey: "food", names: {}, version: "1" });
  });

  it("lists accounts through the client it is given", async () => {
    const client = { api: vi.fn().mockResolvedValue({ accounts: [{ id: "a1", name: "Cash" }] }) };
    const list = await listAccounts(client, "w 1");
    expect(client.api).toHaveBeenCalledWith("GET", "/api/finance/workspaces/w%201/accounts");
    expect(list.map((a) => a.id)).toEqual(["a1"]);
  });

  it("lists categories, with the archived ones on request", async () => {
    const client = { api: vi.fn().mockResolvedValue({}) };
    expect(await listCategories(client, "w1", true)).toEqual([]);
    expect(client.api).toHaveBeenCalledWith("GET", "/api/finance/workspaces/w1/categories?includeArchived=1");
  });
});
