const numberFormatters = new Map<number, Intl.NumberFormat>();
const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
});
const chartDateFormatter = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC'
});

function parseDisplayDate(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])))
    : new Date(value);

  if (
    Number.isNaN(date.getTime()) ||
    (dateOnly && date.toISOString().slice(0, 10) !== value)
  ) {
    throw new RangeError(`Cannot format invalid date: ${value}`);
  }

  return date;
}

export function formatFinancialNumber(value: number, precision = 2): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Cannot format non-finite financial value: ${value}`);
  }

  let formatter = numberFormatters.get(precision);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision
    });
    numberFormatters.set(precision, formatter);
  }

  return formatter.format(value);
}

export function formatPercentage(value: number, precision = 2): string {
  return `${formatFinancialNumber(value, precision)}%`;
}

export function formatProbability(value: number, precision = 1): string {
  return formatPercentage(value * 100, precision);
}

export function formatSignedPercentage(value: number, precision = 2): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatFinancialNumber(Math.abs(value), precision)}%`;
}

export function formatDate(value: string): string {
  return dateFormatter.format(parseDisplayDate(value));
}

export function formatChartDate(value: string): string {
  return chartDateFormatter.format(parseDisplayDate(value));
}

export function formatSourceTimestamp(value: string): string {
  const timestamp = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(value);
  if (!timestamp) {
    throw new RangeError(`Cannot format invalid source timestamp: ${value}`);
  }

  const date = formatDate(timestamp[1]);
  if (!timestamp[2]) return `${date}, time not supplied`;

  const hours = Number(timestamp[2]);
  const minutes = Number(timestamp[3]);
  const seconds = Number(timestamp[4] ?? '0');
  const offset = timestamp[5] && timestamp[5] !== 'Z'
    ? /^([+-])(\d{2}):(\d{2})$/.exec(timestamp[5])
    : undefined;
  if (
    hours > 23 ||
    minutes > 59 ||
    seconds > 59 ||
    (offset && (Number(offset[2]) > 23 || Number(offset[3]) > 59))
  ) {
    throw new RangeError(`Cannot format invalid source timestamp: ${value}`);
  }

  const hour12 = hours % 12 || 12;
  const meridiem = hours < 12 ? 'AM' : 'PM';
  const zone = timestamp[5] === 'Z'
    ? 'UTC'
    : offset
      ? `UTC${timestamp[5]}`
      : 'source timezone unspecified';
  return `${date}, ${hour12}:${timestamp[3]} ${meridiem} ${zone}`;
}

export function humanizeIdentifier(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}
