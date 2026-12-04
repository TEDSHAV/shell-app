export type TimeOrder = "newest" | "oldest";

export function to_day(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Caracas",
    }).format(parsed);
  }
  const text = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  return text;
}

export function day_in_range(
  value: string | null | undefined,
  from: string,
  to: string,
): boolean {
  if (!from && !to) return true;
  const day = to_day(value);
  if (!day) return false;
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function any_day_in_range(
  values: Array<string | null | undefined>,
  from: string,
  to: string,
): boolean {
  if (!from && !to) return true;
  return values.some((value) => day_in_range(value, from, to));
}

export function compare_time(
  a: string | null | undefined,
  b: string | null | undefined,
  order: TimeOrder,
): number {
  const av = a ? Date.parse(a) : 0;
  const bv = b ? Date.parse(b) : 0;
  const a_ok = Number.isFinite(av) ? av : 0;
  const b_ok = Number.isFinite(bv) ? bv : 0;
  return order === "newest" ? b_ok - a_ok : a_ok - b_ok;
}

export function format_ve_datetime(iso: string | null | undefined): string {
  if (!iso) return "";
  const stamp = new Date(iso);
  if (Number.isNaN(stamp.getTime())) {
    return to_day(iso) ?? "";
  }
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(stamp);
}

export function to_ve_datetime_local(iso: string | null | undefined): string {
  if (!iso) return "";
  const stamp = new Date(iso);
  if (Number.isNaN(stamp.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(stamp);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour");
  const minute = get("minute");
  if (!year || !month || !day || !hour || !minute) return "";
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function ve_datetime_local_to_iso(local: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    local.trim(),
  );
  if (!match) return null;
  const [, y, mo, d, h, mi, s = "00"] = match;
  const stamp = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}-04:00`);
  if (Number.isNaN(stamp.getTime())) return null;
  return stamp.toISOString();
}
