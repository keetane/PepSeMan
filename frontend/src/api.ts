export type Row = Record<string, unknown>;

export type Page = {
  rows: Row[];
  total: number;
  page: number;
  page_size: number;
};

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `${response.status} ${response.statusText}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const decimal = new Intl.NumberFormat("en-US", {
  useGrouping: false, minimumFractionDigits: 1, maximumFractionDigits: 1,
});

export function display(value: unknown, numericText = false): string {
  if (value === null || value === undefined || value === "") return "—";
  if (numericText && typeof value === "string" && /^[+-]?(?:\d+\.\d*|\.\d+|\d+)(?:e[+-]?\d+)?$/i.test(value.trim())
      && /[.e]/i.test(value) && Number.isFinite(Number(value))) value = Number(value);
  if (typeof value === "number") {
    if (Number.isInteger(value)) return String(value);
    const rounded = decimal.format(value);
    return rounded === "-0.0" ? "0.0" : rounded;
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

