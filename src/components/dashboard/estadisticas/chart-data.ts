export type ChartRow = Record<string, unknown>;

export type ChartData = {
  title: string;
  xKey: string;
  yKey: string;
  xLabel: string;
  yLabel: string;
  rows: ChartRow[];
};

const TIME_KEY_PATTERN = /(date|time|timestamp|day|month|year|week|quarter|created|updated|period)/i;
const MEASURE_KEY_PATTERN = /(area|amount|count|total|sum|value|quantity|revenue|sales|solicitad|acre|size|volume|population)/i;

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
}

function isTimeValue(value: unknown): boolean {
  if (value instanceof Date) return true;
  if (typeof value !== "string") return false;
  return /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?/.test(value.trim()) || !Number.isNaN(Date.parse(value));
}

function toTimeNumber(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" && value.trim() !== "") {
    const timestamp = Date.parse(value.trim());
    return Number.isNaN(timestamp) ? null : timestamp;
  }
  return null;
}

function humanize(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (letter) => letter.toUpperCase());
}

export function getChartData(rows: ChartRow[] | undefined, question: string): ChartData | null {
  if (!rows?.length) return null;

  const keys = Object.keys(rows[0]).filter((key) =>
    rows.every((row) => row[key] !== null && row[key] !== undefined),
  );
  if (keys.length !== 2) return null;

  const numericKeys = keys.filter((key) =>
    rows.every((row) => toNumber(row[key]) !== null),
  );

  const measureKey = numericKeys.find((key) => MEASURE_KEY_PATTERN.test(key));
  const yKey = measureKey ?? numericKeys.find((key) =>
    !TIME_KEY_PATTERN.test(key) || !rows.every((row) => isTimeValue(row[key])),
  );
  if (!yKey) return null;

  const xKey = keys.find((key) => key !== yKey);
  if (!xKey) return null;

  const isTimeColumn = TIME_KEY_PATTERN.test(xKey) && rows.every((row) => isTimeValue(row[xKey]));
  const normalizedRows = rows
    .map((row) => {
      const rawXValue = row[xKey];
      const xValue = isTimeColumn
        ? toTimeNumber(rawXValue)
        : String(rawXValue);
      return {
        ...row,
        [xKey]: xValue,
        [yKey]: toNumber(row[yKey]),
      };
    })
    .sort((a, b) => {
      if (typeof a[xKey] === "number" && typeof b[xKey] === "number") {
        return a[xKey] - b[xKey];
      }
      return String(a[xKey]).localeCompare(String(b[xKey]), undefined, {
        numeric: true,
      });
    });

  const xLabel = humanize(xKey);
  const yLabel = humanize(yKey);
  const baseTitle = question.trim()
    ? question.trim().replace(/[?.!]+$/, "")
    : `${yLabel} by ${xLabel}`;

  return {
    title: baseTitle,
    xKey,
    yKey,
    xLabel,
    yLabel,
    rows: normalizedRows,
  };
}
