import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeLocal, type LocalDatabase } from "../src/lib/database";
import { addDays, localDay, normalizePhone } from "../src/lib/format";
import {
  hashPin,
  verifyPin,
  login,
  changePin,
  hashToken,
} from "../src/lib/security";
let db: LocalDatabase;
const service = "44444444-4444-4444-8444-444444444405";
const staff = "22222222-2222-4222-8222-222222222222";
const phone = "50688887777";
const day = (() => {
  let d = addDays(localDay(), 2);
  while ([0, 6].includes(new Date(`${d}T12:00:00-06:00`).getUTCDay()))
    d = addDays(d, 1);
  return d;
})();
const start = `${day}T18:00:00-06:00`;
const book = (time = start) =>
  db.rpc<{ id: string }>("app_command", {
    p_action: "book",
    p_data: {
      service_id: service,
      starts_at: time,
      name: "Clienta de prueba",
      phone,
      expected_price: 8000,
      expected_duration: 60,
    },
    p_admin: false,
  });
const cmd = (action: string, data: object, admin = false) =>
  db.rpc("app_command", { p_action: action, p_data: data, p_admin: admin });
before(async () => {
  db = await initializeLocal();
});
after(async () => {
  await db.pg.close();
});
test("El catálogo real carga y la agenda empieza vacía", async () => {
  const p = await db.rpc<{ services: unknown[] }>("app_public", {
    p_demo: true,
  });
  assert.equal(p.services.length, 12);
  assert.deepEqual(await db.rpc("app_phone", { p_phone: phone }), []);
});
test("Normaliza teléfono CR y rechaza números inválidos", () => {
  assert.equal(normalizePhone("8888-7777"), phone);
  assert.equal(normalizePhone("+506 8888 7777"), phone);
  assert.throws(() => normalizePhone("123"));
});
test("Dos reservas concurrentes: exactamente una gana y queda un pago", async () => {
  const results = await Promise.allSettled([book(), book()]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  const a = await db.rpc<{ id: string }[]>("app_phone", { p_phone: phone });
  assert.equal(a.length, 1);
  assert.equal((await db.pg.query("select * from payment")).rows.length, 1);
});
test("Bloquear una cita ocupada falla sin cancelar la cita", async () => {
  await assert.rejects(
    cmd(
      "block",
      {
        starts_at: start,
        ends_at: `${day}T19:00:00-06:00`,
        reason: "Descanso",
      },
      true,
    ),
    /Hay citas/,
  );
});
test("Reprogramar conserva precio y duración aunque cambie el catálogo", async () => {
  const [a] = await db.rpc<{ id: string }[]>("app_phone", { p_phone: phone });
  await db.pg.exec(
    `update service set price=99999,duration_minutes=120 where id='${service}'`,
  );
  await cmd("reschedule", {
    id: a.id,
    phone,
    starts_at: `${day}T19:00:00-06:00`,
  });
  const r = await db.pg.query<{ price: number; duration_minutes: number }>(
    "select price,duration_minutes from appointment where id=$1",
    [a.id],
  );
  assert.equal(r.rows[0].price, 8000);
  assert.equal(r.rows[0].duration_minutes, 60);
  const slots = await db.pg.query("select * from available_slots($1,$2,$3)", [
    service,
    day,
    a.id,
  ]);
  assert.ok(slots.rows.length > 0);
  await db.pg.exec(
    `update service set price=8000,duration_minutes=60 where id='${service}'`,
  );
});
test("Un teléfono diferente no puede modificar una cita", async () => {
  const [a] = await db.rpc<{ id: string }[]>("app_phone", { p_phone: phone });
  await assert.rejects(
    cmd("cancel", { id: a.id, phone: "50688886666" }),
    /teléfono/,
  );
});
test("Cancelar libera horario, conserva pago y audita los cambios", async () => {
  const [a] = await db.rpc<{ id: string }[]>("app_phone", { p_phone: phone });
  await cmd("payment", { id: a.id, status: "paid", method: "Efectivo" }, true);
  await cmd("cancel", { id: a.id, phone });
  const p = await db.pg.query<{ status: string }>(
    "select status from payment where appointment_id=$1",
    [a.id],
  );
  assert.equal(p.rows[0].status, "paid");
  const rows = await db.pg.query<{ starts_at: Date }>(
    "select * from available_slots($1,$2)",
    [service, day],
  );
  assert.ok(
    rows.rows.some(
      (x) =>
        new Date(x.starts_at).getTime() ===
        new Date(`${day}T19:00:00-06:00`).getTime(),
    ),
  );
  assert.equal(
    (
      await db.pg.query(
        "select * from appointment_status_history where appointment_id=$1",
        [a.id],
      )
    ).rows.length,
    3,
  );
});
test("Bloqueo elimina opciones y PostgreSQL impide insertar directamente encima", async () => {
  await cmd(
    "block",
    { starts_at: start, ends_at: `${day}T19:00:00-06:00`, reason: "Descanso" },
    true,
  );
  await assert.rejects(book(), /disponible/);
  const [c] = await db.select<{ id: string }>("customer", { phone });
  await assert.rejects(
    db.pg.query(
      "insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,starts_at,ends_at) values($1,$2,$3,'Prueba','Lifting',8000,60,$4,$5)",
      [staff, c.id, service, start, `${day}T19:00:00-06:00`],
    ),
    /bloqueado/,
  );
});
test("Fuera de jornada, fecha pasada, horizonte y anticipación son rechazados", async () => {
  await assert.rejects(book(`${day}T21:30:00-06:00`), /disponible/);
  await assert.rejects(book("2020-01-01T18:00:00-06:00"), /disponible/);
  await assert.rejects(
    book(`${addDays(day, 90)}T18:00:00-06:00`),
    /disponible/,
  );
  await assert.rejects(
    book(new Date(Date.now() + 30 * 60000).toISOString()),
    /disponible/,
  );
});
test("Reseña se habilita inmediatamente al completar y no se duplica", async () => {
  const a = await book(`${day}T20:00:00-06:00`);
  await assert.rejects(
    cmd("review", {
      id: a.id,
      phone,
      rating: 5,
      comment: "Excelente",
      public_name: "Prueba",
    }),
    /completada/,
  );
  await cmd("status", { id: a.id, status: "completed" }, true);
  await cmd("review", {
    id: a.id,
    phone,
    rating: 5,
    comment: "Excelente",
    public_name: "Prueba",
  });
  await assert.rejects(
    cmd("review", {
      id: a.id,
      phone,
      rating: 5,
      comment: "Otra",
      public_name: "Prueba",
    }),
  );
  const publicData = await db.rpc<{ reviews: unknown[] }>("app_public");
  assert.equal(publicData.reviews.length, 1);
});
test("Límite de una hora impide cambios y conserva la cita", async () => {
  const [c] = await db.select<{ id: string }>("customer", { phone });
  const r = await db.pg.query<{ id: string }>(
    "insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,starts_at,ends_at,status) values($1,$2,$3,'Prueba','Lifting',8000,60,now()+interval '30 minutes',now()+interval '90 minutes','completed') returning id",
    [staff, c.id, service],
  );
  // Isolate the deadline check from the current salon opening hours.
  await db.pg.exec("alter table appointment disable trigger appointment_guard");
  await db.pg.query("update appointment set status='confirmed' where id=$1", [
    r.rows[0].id,
  ]);
  await db.pg.exec("alter table appointment enable trigger appointment_guard");
  await assert.rejects(cmd("cancel", { id: r.rows[0].id, phone }), /plazo/);
});
test("PIN hasheado con sal y comparación correcta", async () => {
  const h = await hashPin("12345678");
  assert.ok(!h.includes("12345678"));
  assert.ok(await verifyPin("12345678", h));
  assert.equal(await verifyPin("87654321", h), false);
});
test("RLS habilitada y funciones no ejecutables por PUBLIC", async () => {
  const r = await db.pg.query<{ relrowsecurity: boolean }>(
    "select relrowsecurity from pg_class where relname='appointment'",
  );
  assert.equal(r.rows[0].relrowsecurity, true);
  const acl = await db.pg.query<{ proacl: string }>(
    "select proacl::text from pg_proc where proname='app_command'",
  );
  assert.ok(!/[{,]=X\//.test(acl.rows[0].proacl));
});
test("Restricción GiST rechaza superposición por inserción SQL directa", async () => {
  const [c] = await db.select<{ id: string }>("customer", { phone });
  const d = addDays(day, 1);
  const sql =
    "insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,starts_at,ends_at) values($1,$2,$3,'Prueba','Lifting',8000,60,$4,$5)";
  await db.pg.query(sql, [
    staff,
    c.id,
    service,
    `${d}T18:00:00-06:00`,
    `${d}T19:00:00-06:00`,
  ]);
  await assert.rejects(
    db.pg.query(sql, [
      staff,
      c.id,
      service,
      `${d}T18:30:00-06:00`,
      `${d}T19:30:00-06:00`,
    ]),
    /appointment_no_overlap/,
  );
  // Adjacent half-open ranges are valid.
  await db.pg.query(sql, [
    staff,
    c.id,
    service,
    `${d}T19:00:00-06:00`,
    `${d}T20:00:00-06:00`,
  ]);
});
test("Intento fallido de reprogramación no libera la reserva original", async () => {
  const d = addDays(day, 1);
  const rows = await db.pg.query<{ id: string; starts_at: Date }>(
    "select id,starts_at from appointment where starts_at=$1",
    [`${d}T18:00:00-06:00`],
  );
  await assert.rejects(
    cmd("reschedule", {
      id: rows.rows[0].id,
      phone,
      starts_at: `${d}T19:00:00-06:00`,
    }),
    /disponible/,
  );
  const current = await db.pg.query<{ starts_at: Date }>(
    "select starts_at from appointment where id=$1",
    [rows.rows[0].id],
  );
  assert.equal(
    +new Date(current.rows[0].starts_at),
    +new Date(rows.rows[0].starts_at),
  );
});
test("Limitación de solicitudes compartida en base de datos", async () => {
  const checks = await Promise.all(
    Array.from({ length: 6 }, () =>
      db.rpc<boolean>("app_limit", {
        p_key: "test-limit",
        p_max: 5,
        p_seconds: 900,
      }),
    ),
  );
  assert.equal(checks.filter(Boolean).length, 5);
});
test("Rol sin privilegios no puede leer historial ni ejecutar funciones de administración", async () => {
  await db.pg.exec(
    "create role beauty_guest; grant usage on schema public to beauty_guest; grant select on appointment to beauty_guest; set role beauty_guest;",
  );
  try {
    assert.equal(
      (await db.pg.query("select * from appointment")).rows.length,
      0,
    );
    await assert.rejects(
      db.pg.query("select app_admin()"),
      /permission denied/,
    );
  } finally {
    await db.pg.exec("reset role");
  }
});
test("Cambiar PIN revoca sesiones y deshabilita el código anterior", async () => {
  process.env.APP_DEMO_MODE = "true";
  globalThis.beautyDatabase = Promise.resolve(db);
  const token = await login("48271635");
  const sessions = await db.select<{ token_hash: string; admin_id: string }>(
    "admin_session",
  );
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].token_hash, hashToken(token));
  assert.notEqual(sessions[0].token_hash, token);
  await changePin(sessions[0].admin_id, "48271635", "87654321");
  assert.equal((await db.select("admin_session")).length, 0);
  await assert.rejects(login("48271635"), /correcto/);
  assert.ok(await login("87654321"));
  globalThis.beautyDatabase = undefined;
});
