import type { IntegrationApi, IntegrationRecord, RecordsQuery } from "@huponx/integration-client";

const PAGE = 500;
/** A stop for a service that never ends its pages: 50 pages are 25 000 records, years of daily readings of many meters. */
const MAX_PAGES = 50;

/** Every record of a query, page after page. */
export async function allRecords(api: IntegrationApi, workspaceId: string, connectionId: string, q: RecordsQuery): Promise<IntegrationRecord[]> {
  const out: IntegrationRecord[] = [];
  let token = "";
  for (let i = 0; i < MAX_PAGES; i++) {
    const page = await api.records(workspaceId, connectionId, { ...q, pageSize: PAGE, ...(token ? { pageToken: token } : {}) });
    out.push(...page.records);
    token = page.next;
    if (!token) break;
  }
  return out;
}
