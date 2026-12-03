/**
 * Starting points for the spec of a provider: a working shape to edit instead of an empty `{}`. The host, the paths and the
 * names of the fields of the answer are the ones to replace (the reference under the editor says what each part does).
 */
export const INVOICE_TEMPLATE = `{
  "allowedHosts": ["api.example.com"],
  "fields": [
    { "key": "username", "label": "Username" },
    { "key": "password", "label": "Password", "secret": true }
  ],
  "auth": [
    {
      "request": {
        "method": "POST",
        "url": "https://api.example.com/login",
        "json": { "username": "{{username}}", "password": "{{password}}" }
      },
      "extract": { "token": "$.access_token" }
    }
  ],
  "datasets": [
    {
      "id": "bills",
      "kind": "invoice",
      "every": "6h",
      "steps": [
        {
          "request": {
            "url": "https://api.example.com/invoices",
            "headers": { "Authorization": "Bearer {{token}}" }
          },
          "list": "$.data[*] || $[*]",
          "map": {
            "externalKey": "$.id",
            "name": "concat('Invoice ', $.month, '/', $.year)",
            "period": "concat($.year, '-', pad($.month, 2))",
            "amountMinor": "int($.total)",
            "currency": "'VND'",
            "dueOn": "date($.dueDate)",
            "paid": "$.isPaid"
          }
        }
      ]
    }
  ]
}
`;

export const USAGE_TEMPLATE = `{
  "allowedHosts": ["api.example.com"],
  "fields": [
    { "key": "username", "label": "Username" },
    { "key": "password", "label": "Password", "secret": true },
    { "key": "customerCode", "label": "Customer code" }
  ],
  "auth": [
    {
      "request": {
        "method": "POST",
        "url": "https://api.example.com/login",
        "json": { "username": "{{username}}", "password": "{{password}}" }
      },
      "extract": { "token": "$.access_token" }
    }
  ],
  "datasets": [
    {
      "id": "daily",
      "kind": "usage",
      "every": "24h",
      "window": { "backfillDays": 90 },
      "steps": [
        {
          "request": {
            "url": "https://api.example.com/usage?code={{customerCode}}&from={{from}}&to={{to}}",
            "headers": { "Authorization": "Bearer {{token}}" }
          },
          "list": "$.data[*] || $[*]",
          "map": {
            "meterId": "{{customerCode}}",
            "granularity": "'day'",
            "periodStart": "date($.date)",
            "quantity": "$.kwh",
            "unit": "'kWh'"
          }
        }
      ]
    }
  ]
}
`;

export const NEW_SPEC = INVOICE_TEMPLATE;

/**
 * Where the text stops being JSON: the index of the first character that cannot be there (the end of the text when it
 * stops short). The engines of the browsers no longer name the position in the message, so it is found here.
 */
export function jsonErrorIndex(text: string): number | undefined {
  let i = 0;
  const fail = (): never => {
    throw i;
  };
  const ws = () => {
    while (i < text.length && " \t\n\r".includes(text[i]!)) i++;
  };
  const lit = (word: string) => {
    for (const ch of word) {
      if (text[i] !== ch) fail();
      i++;
    }
  };
  const str = () => {
    i++; // the opening quote
    while (i < text.length && text[i] !== '"') {
      if (text[i] === "\n") fail();
      if (text[i] === "\\") i++;
      i++;
    }
    if (i >= text.length) fail();
    i++;
  };
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      ws();
      if (text[i] === "}") return void i++;
      for (;;) {
        ws();
        if (text[i] !== '"') fail();
        str();
        ws();
        if (text[i] !== ":") fail();
        i++;
        value();
        ws();
        if (text[i] === ",") {
          i++;
          continue;
        }
        if (text[i] === "}") return void i++;
        fail();
      }
    } else if (c === "[") {
      i++;
      ws();
      if (text[i] === "]") return void i++;
      for (;;) {
        value();
        ws();
        if (text[i] === ",") {
          i++;
          continue;
        }
        if (text[i] === "]") return void i++;
        fail();
      }
    } else if (c === '"') str();
    else if (c === "t") lit("true");
    else if (c === "f") lit("false");
    else if (c === "n") lit("null");
    else {
      const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
      if (!m) fail();
      i += m![0].length;
    }
  };
  try {
    value();
    ws();
    if (i < text.length) return i;
    return undefined;
  } catch (at) {
    return typeof at === "number" ? at : undefined;
  }
}

/** Where a JSON error is, as a line and a column (the place the message names, else found in the text). */
export function errorPlace(message: string, text: string): { line: number; column: number } | undefined {
  const lc = /line (\d+) column (\d+)/i.exec(message);
  if (lc) return { line: Number(lc[1]), column: Number(lc[2]) };
  const pos = /position (\d+)/i.exec(message);
  const at = pos ? Number(pos[1]) : jsonErrorIndex(text);
  if (at === undefined) return undefined;
  const before = text.slice(0, Math.min(at, text.length)).split("\n");
  return { line: before.length, column: (before.at(-1) ?? "").length + 1 };
}

/** The spec with two spaces per level (undefined when it is not JSON). */
export function formatSpec(text: string): string | undefined {
  try {
    return `${JSON.stringify(JSON.parse(text), null, 2)}\n`;
  } catch {
    return undefined;
  }
}
