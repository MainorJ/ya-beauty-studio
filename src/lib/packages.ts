export const HYDRA_POLICY = `💗 Tu experiencia Hydra Lips
Reprogramación: sin costo con un mínimo de 48 horas de anticipación. Con menos de 48 horas se aplica un cargo de ₡5.000.
Si no te presentas, pierdes esa sesión y no podrás reprogramarla ni recuperarla.
Cada sesión dura aproximadamente entre 40 minutos y 1 hora. Llega puntualmente para aprovechar tu espacio.
Las sesiones se realizan con un mínimo de 15 días de separación.
Recibirás una tarjeta personalizada para llevar el control de tus sesiones.
Asiste sin niños ni acompañantes menores de edad.
Gracias por elegir Ya.Beauty.Studio. Tu belleza, nuestro compromiso. 💗`;

import type { Appointment } from "./types";
export function uniquePayments(items: Appointment[]) {
  const payments = new Map<string, Appointment>();
  for (const item of items) {
    const key = item.payment_id || item.booking_id || item.id;
    const previous = payments.get(key);
    if (
      !previous ||
      (previous.status === "cancelled" && item.status !== "cancelled")
    )
      payments.set(key, item);
  }
  return [...payments.values()];
}
export function lateFee(a: Appointment, now = Date.now()) {
  return (a.session_count || 1) > 1 &&
    a.status === "confirmed" &&
    new Date(a.starts_at).getTime() > now &&
    new Date(a.starts_at).getTime() - now <
      (a.reschedule_free_hours ?? 48) * 3600000
    ? (a.late_reschedule_fee ?? 0)
    : 0;
}
