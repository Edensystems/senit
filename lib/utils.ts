export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function formatKes(amount: string | number) {
  const n = typeof amount === "string" ? Number(amount) : amount;
  return `KSH ${n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatOdds(odds: any) {
  const n = Number(odds);
  return isNaN(n) ? String(odds) : n.toFixed(2);
}

export function todayISOInTimezone(timeZone = "Africa/Nairobi") {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
}

export function dateRangeInTimezone(daysBack: number, timeZone = "Africa/Nairobi") {
  const dates: string[] = [];
  const now = new Date();
  for (let i = daysBack; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    try {
      dates.push(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d));
    } catch {
      dates.push(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(d));
    }
  }
  return dates;
}

export function formatDayLabelInTimezone(iso: string, timeZone = "Africa/Nairobi", locale = "en-KE") {
  const d = new Date(iso + "T12:00:00Z");
  const todayIso = todayISOInTimezone(timeZone);
  if (iso === todayIso) return "Today";
  const y = new Date();
  y.setDate(y.getDate() - 1);
  let yIso: string;
  try {
    yIso = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(y);
  } catch {
    yIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(y);
  }
  if (iso === yIso) return "Yesterday";
  try {
    return new Intl.DateTimeFormat(locale, { timeZone, weekday: "short", day: "2-digit", month: "short" }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", weekday: "short", day: "2-digit", month: "short" }).format(d);
  }
}

export function nairobiTodayISO() {
  return todayISOInTimezone("Africa/Nairobi");
}

export function nairobiDateRange(daysBack: number) {
  return dateRangeInTimezone(daysBack, "Africa/Nairobi");
}

export function formatNairobiDayLabel(iso: string) {
  return formatDayLabelInTimezone(iso, "Africa/Nairobi", "en-KE");
}
