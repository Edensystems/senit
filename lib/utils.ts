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

export function nairobiTodayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function nairobiDateRange(daysBack: number) {
  const dates: string[] = [];
  const now = new Date();
  for (let i = daysBack; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    dates.push(iso);
  }
  return dates;
}

export function formatNairobiDayLabel(iso: string) {
  const d = new Date(iso + "T12:00:00");
  const todayIso = nairobiTodayISO();
  if (iso === todayIso) return "Today";
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(y);
  if (iso === yIso) return "Yesterday";
  return new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", weekday: "short", day: "2-digit", month: "short" }).format(d);
}
