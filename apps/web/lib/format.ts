// lib/format.ts
// Times are ALWAYS shown in the clinic's time zone (from settings), never the browser's.

export function formatDate(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatTime(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, tz: string): string {
  return `${formatDate(iso, tz)}, ${formatTime(iso, tz)}`;
}

// For plain dates like a date of birth ("1995-04-12"): no time zone shifting.
export function formatDateOnly(value: string): string {
  const [y, m, d] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

// Money arrives as a string such as "18000.00".
export function formatMoney(value: string | number, currency: string): string {
  const n = typeof value === "string" ? Number(value) : value;
  if (currency === "PKR") {
    return `Rs ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toLocaleString("en-US")}`;
  }
}

// "34 y", "8 mo", or a dash when unknown.
export function ageLabel(dob: string | null | undefined, now = new Date()): string {
  if (!dob) return "—";
  const [y, m, d] = dob.split("-").map(Number);
  const month = now.getMonth() + 1;
  let years = now.getFullYear() - y;
  if (month < m || (month === m && now.getDate() < d)) years -= 1;
  if (years < 0) return "—";
  if (years < 2) {
    const months =
      (now.getFullYear() - y) * 12 + (month - m) - (now.getDate() < d ? 1 : 0);
    return `${Math.max(months, 0)} mo`;
  }
  return `${years} y`;
}

export const fullPersonName = (p: { first_name: string; last_name: string }) =>
  `${p.first_name} ${p.last_name}`;
