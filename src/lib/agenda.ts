import { addDays, localDay } from "./format";
import type {
  AdminData,
  Appointment,
  Block,
  Hours,
  WeekAvailability,
} from "./types";
export function mondayOfWeek(day: string) {
  const weekday = new Date(`${day}T12:00:00-06:00`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}
export function weekSummary(
  day: string,
  appointments: Appointment[],
  blocks: Block[],
  hours: Hours[],
) {
  const monday = mondayOfWeek(day);
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    const from = +new Date(`${date}T00:00:00-06:00`);
    const to = +new Date(`${addDays(date, 1)}T00:00:00-06:00`);
    const weekday = new Date(`${date}T12:00:00-06:00`).getUTCDay();
    const count = appointments.filter(
      (a) =>
        (a.status === "confirmed" || a.status === "completed") &&
        localDay(new Date(a.starts_at)) === date,
    ).length;
    const blocked = blocks.filter(
      (b) => +new Date(b.starts_at) < to && +new Date(b.ends_at) > from,
    ).length;
    return {
      date,
      count,
      blocked,
      working: hours.some((h) => h.weekday === weekday && h.active),
    };
  });
}

function instant(day: string, time: string) {
  return +new Date(`${day}T${time.length === 5 ? `${time}:00` : time}-06:00`);
}

// Calculated on the server from the same schedule rules as available_slots.
// A green day means at least one active service has a valid start, not that
// every service fits. No private appointment fields leave this function.
export function currentWeekAvailability(
  data: AdminData,
  now = Date.now(),
): WeekAvailability[] {
  const today = localDay(new Date(now));
  const monday = mondayOfWeek(today);
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    const result = (status: WeekAvailability["status"]): WeekAvailability => ({
      date,
      status,
    });
    if (date < today) return result("past");
    const weekday = new Date(`${date}T12:00:00-06:00`).getUTCDay();
    const hours = data.hours.find((h) => h.weekday === weekday && h.active);
    if (!hours) return result("closed");
    const from = instant(date, hours.opens),
      to = instant(date, hours.closes);
    if (to <= now) return result("past");
    const blocks = data.blocks
      .map((b) => ({ from: +new Date(b.starts_at), to: +new Date(b.ends_at) }))
      .filter((b) => b.from < to && b.to > from)
      .sort((a, b) => a.from - b.from);
    let covered = from;
    for (const block of blocks) {
      if (block.from > covered) break;
      covered = Math.max(covered, block.to);
    }
    if (covered >= to) return result("closed");
    const services = data.services.filter(
      (s) =>
        s.active &&
        date <=
          addDays(
            today,
            Math.min(
              data.settings.horizon_days,
              (s.session_count || 1) > 1
                ? (s.package_horizon_days ?? 180) -
                    ((s.session_count || 1) - 1) * (s.min_interval_days ?? 15)
                : data.settings.horizon_days,
            ),
          ),
    );
    if (!data.services.some((s) => s.active)) return result("closed");
    const busy = [
      ...blocks,
      ...data.appointments
        .filter(
          (a) =>
            a.status === "confirmed" ||
            (a.status === "completed" && (a.buffer_minutes || 0) > 0),
        )
        .map((a) => ({
          from: +new Date(a.starts_at),
          to: a.occupied_until
            ? +new Date(a.occupied_until)
            : +new Date(a.ends_at) + (a.buffer_minutes || 0) * 60000,
        })),
    ];
    const notice = now + data.settings.min_notice_hours * 3600000;
    const step = data.settings.slot_minutes * 60000;
    if (!Number.isFinite(from) || !Number.isFinite(to) || step <= 0)
      return result("closed");
    for (let start = from; start < to; start += step) {
      if (start < notice) continue;
      for (const service of services) {
        const end =
          start +
          (service.duration_minutes + (service.buffer_minutes || 0)) * 60000;
        if (end <= to && !busy.some((b) => b.from < end && b.to > start))
          return result("available");
      }
    }
    return result("full");
  });
}

export const availabilityLabels = {
  available: "Disponible",
  full: "Sin espacios",
  closed: "Cerrado",
  past: "Finalizado",
} as const;
