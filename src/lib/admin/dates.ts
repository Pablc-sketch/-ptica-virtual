// Fechas de negocio en hora de Chile continental, sin depender de la zona del servidor.
const TZ = "America/Santiago";
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Día en Santiago, "2026-12-29". */
export const dayKey = (d: Date | string) => dayFmt.format(typeof d === "string" ? new Date(d) : d);
export const addDays = (key: string, n: number) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export const PERIODS = [
  { key: "7", label: "7 días", days: 7 }, { key: "30", label: "30 días", days: 30 },
  { key: "90", label: "90 días", days: 90 }, { key: "365", label: "12 meses", days: 365 },
] as const;
export type PeriodKey = (typeof PERIODS)[number]["key"];
export type Range = { from: string; to: string; prevFrom: string; prevTo: string; days: number };

export function rangeFor(key: string | undefined, now: Date): Range & { key: PeriodKey } {
  const p = PERIODS.find((x) => x.key === key) ?? PERIODS[1];
  const to = dayKey(now), from = addDays(to, -(p.days - 1));
  return { key: p.key, days: p.days, from, to, prevFrom: addDays(from, -p.days), prevTo: addDays(from, -1) };
}

const short = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short" });
const month = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", month: "short", year: "2-digit" });
export const shortDay = (key: string) => short.format(new Date(`${key}T12:00:00Z`)).replace(".", "");
export const monthName = (key: string) => month.format(new Date(`${key.slice(0, 7)}-15T12:00:00Z`)).replace(".", "");
const full = new Intl.DateTimeFormat("es-CL", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const dateTime = (iso: string) => full.format(new Date(iso)).replace(".", "");
export const ageDays = (iso: string, now: Date) => daysBetween(dayKey(iso), dayKey(now));
