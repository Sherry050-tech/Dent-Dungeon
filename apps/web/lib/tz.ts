// lib/tz.ts
// Time zone helpers built on Intl (no library). Everything here works in the CLINIC's zone.
// "date key" = "YYYY-MM-DD" in that zone.

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    cache.set(tz, f);
  }
  return f;
}

export function zonedParts(date: Date, tz: string) {
  const parts = formatter(tz).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

export function tzOffsetMinutes(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const real = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - real) / 60000);
}

/** A wall-clock time in `tz` to the real moment (handles daylight saving). */
export function zonedTimeToUtc(
  y: number,
  m: number,
  d: number,
  h: number,
  mi: number,
  tz: string
): Date {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off1 = tzOffsetMinutes(new Date(guess), tz);
  let t = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(new Date(t), tz);
  if (off2 !== off1) t = guess - off2 * 60000;
  return new Date(t);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKeyInTz(value: Date | string, tz: string): string {
  const p = zonedParts(typeof value === "string" ? new Date(value) : value, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function parseDateKey(key: string): { y: number; m: number; d: number } {
  const [y, m, d] = key.split("-").map(Number);
  return { y, m, d };
}

export function addDaysKey(key: string, days: number): string {
  const { y, m, d } = parseDateKey(key);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeekdayKey = (typeof WEEKDAYS)[number];

export function weekdayKeyOf(key: string): WeekdayKey {
  const { y, m, d } = parseDateKey(key);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Monday of the week that contains `key`. */
export function mondayOf(key: string): string {
  const { y, m, d } = parseDateKey(key);
  const index = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDaysKey(key, -index);
}

export function startOfDayUtc(key: string, tz: string): Date {
  const { y, m, d } = parseDateKey(key);
  return zonedTimeToUtc(y, m, d, 0, 0, tz);
}

/** Date key + "HH:MM" in the clinic zone to an ISO string in UTC (ends with Z). */
export function toIsoUtc(key: string, time: string, tz: string): string {
  const { y, m, d } = parseDateKey(key);
  const [h, mi] = time.split(":").map(Number);
  return zonedTimeToUtc(y, m, d, h, mi, tz).toISOString();
}

export function minutesIntoDay(iso: string, tz: string): number {
  const p = zonedParts(new Date(iso), tz);
  return p.hour * 60 + p.minute;
}

export function hhmm(totalMinutes: number): string {
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
