import type { IntegrationApi, IntegrationRecord } from "@huponx/integration-client";
import { allRecords } from "./evnData";

const r = (id: string): IntegrationRecord => ({ id, connectionId: "c1", dataset: "", kind: "usage", externalKey: id, payloadJson: "{}" });

describe("allRecords", () => {
  it("follows the page tokens until the last page", async () => {
    const records = vi.fn(async (_w: string, _c: string, q: { pageToken?: string }) => (q.pageToken === "t2" ? { records: [r("3")], next: "" } : q.pageToken === "t1" ? { records: [r("2")], next: "t2" } : { records: [r("1")], next: "t1" }));
    const out = await allRecords({ records } as unknown as IntegrationApi, "w1", "c1", { kind: "usage", granularity: "day", from: "2026-01-01" });
    expect(out.map((x) => x.id)).toEqual(["1", "2", "3"]);
    expect(records).toHaveBeenCalledTimes(3);
    expect(records).toHaveBeenNthCalledWith(1, "w1", "c1", { kind: "usage", granularity: "day", from: "2026-01-01", pageSize: 500 });
    expect(records).toHaveBeenNthCalledWith(3, "w1", "c1", expect.objectContaining({ pageToken: "t2" }));
  });
});
