import { test } from "node:test";
import assert from "node:assert/strict";
import { mondayOfWeek, weekSummary } from "../src/lib/agenda";
import { currentWeekAvailability } from "../src/lib/agenda";
import { buildWeekStory } from "../src/lib/weekly-story";
import type { AdminData, WeekAvailability } from "../src/lib/types";
import type { Appointment, Block, Hours } from "../src/lib/types";
test("Semana: lunes a domingo, incluido cambio de mes/año", () => {
  assert.equal(mondayOfWeek("2027-01-03"), "2026-12-28");
  assert.equal(mondayOfWeek("2026-11-23"), "2026-11-23");
});

const now = +new Date("2026-11-23T10:00:00-06:00");
function agenda(): AdminData {
  return {
    salon: { name: "Estudio de prueba" },
    settings: { horizon_days: 60, slot_minutes: 15, min_notice_hours: 3 },
    hours: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      opens: "08:00:00",
      closes: "18:00:00",
      active: true,
    })),
    services: [
      {
        active: true,
        duration_minutes: 60,
        buffer_minutes: 15,
        session_count: 1,
      },
    ],
    appointments: [],
    blocks: [],
  } as unknown as AdminData;
}
test("Disponibilidad sin filtros: una cita no significa día completo", () => {
  const data = agenda();
  data.appointments = [
    {
      status: "confirmed",
      starts_at: "2026-11-24T10:00:00-06:00",
      ends_at: "2026-11-24T11:00:00-06:00",
      buffer_minutes: 15,
    },
  ] as Appointment[];
  const days = currentWeekAvailability(data, now);
  assert.equal(days.length, 7);
  assert.equal(days[1].status, "available");
  assert.deepEqual(Object.keys(days[1]).sort(), ["date", "status"]);
});
test("Disponibilidad: distingue jornada llena, bloqueo completo y descanso", () => {
  const data = agenda();
  data.appointments = [
    {
      status: "confirmed",
      starts_at: "2026-11-24T08:00:00-06:00",
      ends_at: "2026-11-24T17:45:00-06:00",
      buffer_minutes: 15,
    },
  ] as Appointment[];
  data.blocks = [
    {
      starts_at: "2026-11-25T08:00:00-06:00",
      ends_at: "2026-11-25T18:00:00-06:00",
    },
  ] as Block[];
  data.hours.find((h) => h.weekday === 4)!.active = false;
  const days = currentWeekAvailability(data, now);
  assert.equal(days[1].status, "full");
  assert.equal(days[2].status, "closed");
  assert.equal(days[3].status, "closed");
});
test("Disponibilidad: no anuncia un hueco si no cabe la atención más preparación", () => {
  const data = agenda();
  data.hours.forEach((h) => {
    h.opens = "17:00";
    h.closes = "18:00";
  });
  assert.equal(currentWeekAvailability(data, now)[1].status, "full");
  data.services.push({
    ...data.services[0],
    duration_minutes: 30,
    buffer_minutes: 0,
  });
  assert.equal(currentWeekAvailability(data, now)[1].status, "available");
});
test("Disponibilidad: cancelaciones y ausencias liberan; completadas con preparación conservan espacio", () => {
  const data = agenda();
  data.hours.forEach((h) => {
    h.opens = "17:00";
    h.closes = "18:00";
  });
  data.services[0].buffer_minutes = 0;
  const a = {
    starts_at: "2026-11-24T17:00:00-06:00",
    ends_at: "2026-11-24T18:00:00-06:00",
    buffer_minutes: 15,
  } as Appointment;
  for (const status of ["cancelled", "no_show"] as const) {
    data.appointments = [{ ...a, status }];
    assert.equal(currentWeekAvailability(data, now)[1].status, "available");
  }
  data.appointments = [{ ...a, status: "completed" }];
  assert.equal(currentWeekAvailability(data, now)[1].status, "full");
});
test("Disponibilidad: anticipación mínima y días finalizados, en hora de Costa Rica", () => {
  const data = agenda();
  const later = +new Date("2026-11-24T16:00:00-06:00");
  const days = currentWeekAvailability(data, later);
  assert.equal(days[0].status, "past");
  assert.equal(days[1].status, "full");
  assert.equal(days[2].status, "available");
});
test("Disponibilidad: varios bloqueos contiguos pueden cerrar el día completo", () => {
  const data = agenda();
  data.blocks = [
    {
      starts_at: "2026-11-24T08:00:00-06:00",
      ends_at: "2026-11-24T12:00:00-06:00",
    },
    {
      starts_at: "2026-11-24T12:00:00-06:00",
      ends_at: "2026-11-24T18:00:00-06:00",
    },
  ] as Block[];
  assert.equal(currentWeekAvailability(data, now)[1].status, "closed");
  data.blocks[1].starts_at = "2026-11-24T14:00:00-06:00";
  assert.equal(currentWeekAvailability(data, now)[1].status, "available");
});
test("Disponibilidad: un paquete no anuncia una primera fecha que impida terminar sus sesiones", () => {
  const data = agenda();
  data.services[0] = {
    ...data.services[0],
    session_count: 3,
    min_interval_days: 15,
    package_horizon_days: 31,
  };
  const days = currentWeekAvailability(data, now);
  assert.equal(days[1].status, "available");
  assert.equal(days[2].status, "full");
});
test("Tarjeta: formato vertical, texto escapado y solo dominio público sin datos de citas", () => {
  const days = currentWeekAvailability(agenda(), now);
  const svg = buildWeekStory({
    salonName: 'Y&A <Studio> "Prueba"',
    days: days.map((d) => ({
      ...d,
      customer_name: "CLIENTA PRIVADA",
      phone: "88887777",
    })),
    publicUrl: "https://estudio.test/mis-citas?phone=88887777#privado",
  });
  assert.match(svg, /width="1080" height="1920"/);
  assert.match(svg, /Y&amp;A &lt;Studio&gt;/);
  assert.match(svg, /estudio\.test/);
  assert.ok(!svg.includes("88887777"));
  assert.ok(!svg.includes("CLIENTA PRIVADA"));
  assert.ok(!svg.includes("mis-citas"));
  assert.equal((svg.match(/translate\(78 /g) || []).length, 7);
  assert.throws(
    () =>
      buildWeekStory({
        salonName: "Estudio",
        days: [] as WeekAvailability[],
        publicUrl: "https://estudio.test",
      }),
    /Actualiza/,
  );
});
test("Ocupación: distingue citas, cancelaciones, ausencias, descanso y bloques entre días", () => {
  const appointments = [
    { starts_at: "2026-11-23T01:00:00Z", status: "confirmed" },
    { starts_at: "2026-11-23T18:00:00-06:00", status: "confirmed" },
    { starts_at: "2026-11-23T19:00:00-06:00", status: "cancelled" },
    { starts_at: "2026-11-23T20:00:00-06:00", status: "no_show" },
  ] as Appointment[];
  const blocks = [
    {
      starts_at: "2026-11-23T23:00:00-06:00",
      ends_at: "2026-11-25T00:00:00-06:00",
    },
  ] as Block[];
  const hours = [
    { weekday: 1, active: true },
    { weekday: 2, active: true },
  ] as Hours[];
  const week = weekSummary("2026-11-23", appointments, blocks, hours);
  assert.equal(week.length, 7);
  assert.equal(week[0].count, 1);
  assert.equal(week[0].blocked, 1);
  assert.equal(week[1].blocked, 1);
  assert.equal(week[2].blocked, 0);
  assert.equal(week[2].working, false);
});
