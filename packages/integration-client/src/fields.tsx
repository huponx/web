import { TextField } from "@huponx/ui-kit";
import type { ProviderField } from "./api";

export interface CredentialFieldsProps {
  fields: ProviderField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}

/** The inputs of a provider generated from its `fields`: secret ones are password inputs the browser must not fill or remember. */
export function CredentialFields({ fields, values, onChange }: CredentialFieldsProps) {
  return (
    <>
      {fields.map((f) => (
        <TextField
          key={f.key}
          label={f.label || f.key}
          name={f.key}
          type={f.secret ? "password" : "text"}
          autoComplete={f.secret ? "new-password" : "off"}
          spellCheck={false}
          autoCapitalize="off"
          clearable={false}
          required={!f.optional}
          value={values[f.key] ?? ""}
          onChange={(e) => onChange(f.key, e.target.value)}
        />
      ))}
    </>
  );
}

/** The values to send: only the fields that have a value. */
export const filled = (values: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""));

/** Every required field has a value. */
export const complete = (fields: ProviderField[], values: Record<string, string>): boolean => fields.every((f) => f.optional || (values[f.key] ?? "") !== "");
