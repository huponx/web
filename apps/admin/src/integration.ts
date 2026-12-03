import { useAuth } from "@huponx/auth-client";
import { integrationApi } from "@huponx/integration-client";
import type { IntegrationApi } from "@huponx/integration-client";
import { useMemo } from "react";

export function useIntegration(): IntegrationApi {
  const { client } = useAuth();
  return useMemo(() => integrationApi(client), [client]);
}

export interface SpecField {
  key: string;
  label: string;
  secret: boolean;
}

export interface ParsedSpec {
  /** The text of the JSON error; empty when the text is valid. */
  error: string;
  fields: SpecField[];
  datasets: string[];
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads what the test panel needs from the spec of the editor (`fields: [{key, secret}]` and the ids of its `datasets`). */
export function parseSpec(text: string): ParsedSpec {
  let spec: unknown;
  try {
    spec = JSON.parse(text);
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e), fields: [], datasets: [] };
  }
  if (!record(spec)) return { error: "", fields: [], datasets: [] };
  const fields = (Array.isArray(spec.fields) ? spec.fields : []).flatMap((f): SpecField[] =>
    record(f) && typeof f.key === "string" && f.key ? [{ key: f.key, label: typeof f.label === "string" && f.label ? f.label : f.key, secret: f.secret === true }] : [],
  );
  const raw = spec.datasets;
  const datasets = Array.isArray(raw) ? raw.flatMap((d): string[] => (typeof d === "string" ? [d] : record(d) && typeof (d.id ?? d.name) === "string" ? [String(d.id ?? d.name)] : [])) : record(raw) ? Object.keys(raw) : [];
  return { error: "", fields, datasets };
}

/** A payload as JSON for people (the text itself when it is not JSON). */
export function pretty(payloadJson: string): string {
  try {
    return JSON.stringify(JSON.parse(payloadJson), null, 2);
  } catch {
    return payloadJson;
  }
}
