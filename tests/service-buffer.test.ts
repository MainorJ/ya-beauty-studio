import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { initializeLocal, type LocalDatabase } from "../src/lib/database";
import { addDays, localDay } from "../src/lib/format";
import { commandSchemas } from "../src/lib/validation";

const service = "44444444-4444-4444-8444-444444444405";
const otherService = "44444444-4444-4444-8444-444444444406";
const staff = "22222222-2222-4222-8222-222222222222";
const phone = "50688887777";
const day = addDays(localDay(), 4);
const instant = (time: string) => `${day}T${time}:00-06:00`;
let db: LocalDatabase;
const cmd = (action: string, data: object, admin = true) =>
  db.rpc<{ id: string }>("app_command", {
    p_action: action,
    p_data: data,
    p_admin: admin,
  });
const book = (time: string, serviceId = service) =>
  cmd("book", {
    service_id: serviceId,
    starts_at: instant(time),
    name: "Prueba de preparación",
    phone,
  });
async function available(time: string, serviceId = service, exclude?: string) {
  const result = await db.pg.query<{ starts_at: Date }>(
    "select * from available_slots($1,$2,$3)",
    [serviceId, day, exclude ?? null],
  );
  return result.rows.some(
    (row) => +new Date(row.starts_at) === +new Date(instant(time)),
  );
}
before(async () => {
  db = await initializeLocal();
});
after(async () => {
  await db.pg.close();
});
beforeEach(async () => {
  // This database is an isolated in-memory test instance, never production.
  await db.pg.exec("truncate appointment, schedule_block cascade");
  await db.pg.exec(
    "update service set duration_minutes=60,buffer_minutes=0; update business_hours set opens='08:00',closes='22:00',active=true",
  );
});

test("Servicio: valida minutos enteros entre 0 y 720", async () => {
  const [row] = (await db.rpc<{ services: object[] }>("app_admin")).services;
  for (const minutes of [0, 15, 720])
    assert.equal(
      commandSchemas.service.safeParse({ ...row, buffer_minutes: minutes })
        .success,
      true,
    );
  for (const minutes of [-1, 1.5, 721])
    assert.equal(
      commandSchemas.service.safeParse({ ...row, buffer_minutes: minutes })
        .success,
      false,
    );
  await assert.rejects(
    db.pg.query("update service set buffer_minutes=-1 where id=$1", [service]),
    /check constraint/,
  );
});

test("Servicio: guarda la preparación y una edición desde la app anterior la conserva", async () => {
  const data = await db.rpc<{
    services: { id: string; buffer_minutes: number }[];
  }>("app_admin");
  const row = data.services.find((s) => s.id === service)!;
  await cmd("service", { ...row, buffer_minutes: 20 });
  const { buffer_minutes: ignored, ...oldPayload } = row;
  await cmd("service", { ...oldPayload, description: "Edición compatible" });
  const result = await db.pg.query<{ buffer_minutes: number }>(
    "select buffer_minutes from service where id=$1",
    [service],
  );
  assert.equal(result.rows[0].buffer_minutes, 20);
});

test("Una hora de servicio y 15 minutos extra permiten la siguiente cita a las 19:15", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  await book("18:00");
  assert.equal(await available("19:00", otherService), false);
  assert.equal(await available("19:15", otherService), true);
  await assert.rejects(book("19:00", otherService), /disponible/);
  await book("19:15", otherService);
});

test("La preparación de una nueva cita tampoco puede invadir una cita posterior", async () => {
  await book("19:00", otherService);
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  assert.equal(await available("18:00"), false);
  assert.equal(await available("17:45"), true);
  await assert.rejects(book("18:00"), /disponible/);
  await book("17:45");
});

test("Cero minutos permite citas consecutivas y 20 minutos respeta la cuadrícula de 15", async () => {
  const a = await book("18:00");
  assert.equal(await available("19:00", otherService), true);
  await cmd("cancel", { id: a.id });
  await db.pg.query("update service set buffer_minutes=20 where id=$1", [
    service,
  ]);
  await book("18:00");
  assert.equal(await available("19:15", otherService), false);
  assert.equal(await available("19:30", otherService), true);
});

test("El servicio y el descanso deben terminar antes del cierre", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  assert.equal(await available("21:00"), false);
  assert.equal(await available("20:45"), true);
  await assert.rejects(book("21:00"), /disponible/);
  await book("20:45");
});

test("Un bloqueo elimina citas cuya preparación invadiría el bloqueo", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  await cmd("block", {
    starts_at: instant("19:00"),
    ends_at: instant("19:15"),
    reason: "Bloqueo de prueba",
  });
  assert.equal(await available("18:00"), false);
  assert.equal(await available("17:45"), true);
  await assert.rejects(book("18:00"), /disponible/);
});

test("Bloqueos y cambios de horario protegen el descanso de citas reservadas", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  await book("18:00");
  await assert.rejects(
    cmd("block", {
      starts_at: instant("19:00"),
      ends_at: instant("19:15"),
      reason: "Bloqueo de prueba",
    }),
    /Hay citas/,
  );
  await assert.rejects(
    cmd("hours", {
      weekday: new Date(instant("12:00")).getUTCDay(),
      opens: "08:00",
      closes: "19:00",
      active: true,
    }),
    /preparación fuera de horario/,
  );
});

test("Reprogramar conserva la preparación acordada y libera el horario anterior", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  const a = await book("18:00");
  await db.pg.query(
    "update service set duration_minutes=120,buffer_minutes=45 where id=$1",
    [service],
  );
  assert.equal(await available("20:45", service, a.id), true);
  await cmd("reschedule", { id: a.id, starts_at: instant("20:45") });
  const result = await db.pg.query<{
    duration_minutes: number;
    buffer_minutes: number;
    ends_at: Date;
    occupied_until: Date;
  }>("select * from appointment where id=$1", [a.id]);
  assert.equal(result.rows[0].duration_minutes, 60);
  assert.equal(result.rows[0].buffer_minutes, 15);
  assert.equal(+new Date(result.rows[0].ends_at), +new Date(instant("21:45")));
  assert.equal(
    +new Date(result.rows[0].occupied_until),
    +new Date(instant("22:00")),
  );
  assert.equal(await available("18:00", otherService), true);
  assert.equal(await available("21:45", otherService), false);
});

test("Reprogramación fallida mantiene cita y preparación en el horario original", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  const a = await book("18:00");
  await book("20:00", otherService);
  await assert.rejects(
    cmd("reschedule", { id: a.id, starts_at: instant("19:00") }),
    /disponible/,
  );
  const result = await db.pg.query<{ starts_at: Date }>(
    "select starts_at from appointment where id=$1",
    [a.id],
  );
  assert.equal(
    +new Date(result.rows[0].starts_at),
    +new Date(instant("18:00")),
  );
  assert.equal(await available("19:00", otherService), false);
});

test("Cancelar libera también la preparación y completar la mantiene", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  const a = await book("18:00");
  await cmd("cancel", { id: a.id });
  assert.equal(await available("19:00", otherService), true);
  const b = await book("18:00");
  await cmd("status", { id: b.id, status: "completed" });
  assert.equal(await available("19:00", otherService), false);
  assert.equal(await available("19:15", otherService), true);
});

test("Dos reservas concurrentes que solo coinciden en el descanso: una gana", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  const results = await Promise.allSettled([
    book("18:00"),
    book("19:00", otherService),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
});

test("PostgreSQL impide insertar directamente sobre el descanso de una cita", async () => {
  await db.pg.query("update service set buffer_minutes=15 where id=$1", [
    service,
  ]);
  await book("18:00");
  const [customer] = await db.select<{ id: string }>("customer", { phone });
  const sql =
    "insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,starts_at,ends_at) values($1,$2,$3,'Prueba','Prueba',8000,60,$4,$5)";
  await assert.rejects(
    db.pg.query(sql, [
      staff,
      customer.id,
      otherService,
      instant("19:00"),
      instant("20:00"),
    ]),
    /appointment_no_overlap/,
  );
  await db.pg.query(sql, [
    staff,
    customer.id,
    otherService,
    instant("19:15"),
    instant("20:15"),
  ]);
});

test("PostgreSQL rechaza preparación fuera del horario incluso por SQL directo", async () => {
  await book("18:00");
  const [customer] = await db.select<{ id: string }>("customer", { phone });
  await assert.rejects(
    db.pg.query(
      "insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,buffer_minutes,starts_at,ends_at) values($1,$2,$3,'Prueba','Prueba',8000,60,15,$4,$5)",
      [staff, customer.id, service, instant("21:00"), instant("22:00")],
    ),
    /horario de atención/,
  );
});

test("Migración sobre la versión anterior conserva registros y puede repetirse", async () => {
  const legacy = new PGlite({ extensions: { btree_gist } });
  try {
    await legacy.waitReady;
    await legacy.exec(
      await readFile("supabase/migrations/001_schema.sql", "utf8"),
    );
    await legacy.exec(await readFile("supabase/seed.sql", "utf8"));
    await legacy.exec(
      "update business_hours set opens='08:00',closes='22:00',active=true",
    );
    await legacy.query("select app_command('book',$1::jsonb,true)", [
      JSON.stringify({
        service_id: service,
        starts_at: instant("18:00"),
        name: "Reserva anterior",
        phone,
      }),
    ]);
    // Legacy completed appointments could overlap later confirmed bookings.
    await legacy.exec(
      "update appointment set status='completed'; update payment set status='paid',paid_at=now(); insert into admin_user(salon_id,pin_hash) select id,'hash-conservado' from salon",
    );
    await legacy.query("select app_command('book',$1::jsonb,true)", [
      JSON.stringify({
        service_id: service,
        starts_at: instant("18:00"),
        name: "Reserva vigente",
        phone,
      }),
    ]);
    const snapshot = async () => {
      const result: Record<string, unknown[]> = {};
      for (const table of [
        "service",
        "appointment",
        "customer",
        "payment",
        "appointment_status_history",
        "admin_user",
      ])
        result[table] = (
          await legacy.query(
            `select to_jsonb(t)-'buffer_minutes'-'occupied_until' as row from ${table} t order by id`,
          )
        ).rows;
      return result;
    };
    const previous = await snapshot();
    const migration = await readFile(
      "supabase/migrations/003_service_buffer.sql",
      "utf8",
    );
    await legacy.exec(migration);
    assert.deepEqual(await snapshot(), previous);
    await legacy.query("update service set buffer_minutes=25 where id=$1", [
      service,
    ]);
    await legacy.exec(migration);
    assert.equal(
      (
        await legacy.query<{ buffer_minutes: number }>(
          "select buffer_minutes from service where id=$1",
          [service],
        )
      ).rows[0].buffer_minutes,
      25,
    );
    assert.equal(
      (
        await legacy.query(
          "select * from appointment where buffer_minutes<>0 or occupied_until<>ends_at",
        )
      ).rows.length,
      0,
    );
  } finally {
    await legacy.close();
  }
});
