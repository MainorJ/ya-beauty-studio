export const TZ = "America/Costa_Rica";
export const money = (v: number) =>
  new Intl.NumberFormat("es-CR", {
    style: "currency",
    currency: "CRC",
    maximumFractionDigits: 0,
  }).format(v);
export const duration = (m: number) =>
  m < 60
    ? `${m} min`
    : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
export const dateLabel = (
  v: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  },
) =>
  new Intl.DateTimeFormat("es-CR", { ...options, timeZone: TZ }).format(
    new Date(v),
  );
export const timeLabel = (v: string) =>
  dateLabel(v, { hour: "numeric", minute: "2-digit", hour12: true });
export function localDay(value: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00-06:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return localDay(d);
}
// datetime-local omits seconds when they are zero. Keep its wall-clock time
// and any explicit offset; never interpret it using the device's timezone.
export const withDateTimeSeconds = (value: string) =>
  value.replace(/(T\d{2}:\d{2})(?=Z$|[+-]\d{2}:\d{2}$|$)/, "$1:00");
export function normalizePhone(value: string) {
  let n = value.replace(/\D/g, "");
  if (n.length === 8) n = "506" + n;
  if (!/^506[2-8]\d{7}$/.test(n))
    throw new Error("Ingresa un teléfono de Costa Rica de 8 dígitos.");
  return n;
}
export function whatsapp(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
export const statusLabel: Record<string, string> = {
  confirmed: "Confirmada",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
  pending: "Pendiente",
  paid: "Pagado",
  cancel: "Cancelación",
  reschedule: "Reprogramación",
};
