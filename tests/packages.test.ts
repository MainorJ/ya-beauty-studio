import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { initializeLocal, type LocalDatabase } from "../src/lib/database";
import { addDays, localDay } from "../src/lib/format";
import { uniquePayments, lateFee } from "../src/lib/packages";
import { commandSchemas } from "../src/lib/validation";
import type { AdminData, Appointment } from "../src/lib/types";

const service = "44444444-4444-4444-8444-444444444406";
const single = "44444444-4444-4444-8444-444444444405";
const staff = "22222222-2222-4222-8222-222222222222";
const phone = "50688887777";
let db: LocalDatabase;
const when = (day: number, time = "10:00") =>
  `${addDays(localDay(), day)}T${time}:00-06:00`;
const cmd = (action: string, data: object, admin = true) =>
  db.rpc<any>("app_command", {
    p_action: action,
    p_data: data,
    p_admin: admin,
  });
const booking = (days = [3, 18, 33], extra: object = {}) => ({
  service_id: service,
  starts_at: when(days[0]),
  starts_at_list: days.map((d) => when(d)),
  name: "Prueba de paquete",
  phone,
  consent: true,
  expected_price: 60000,
  expected_duration: 60,
  expected_sessions: 3,
  expected_policy: "Política guardada",
  expected_interval: 15,
  expected_free_hours: 48,
  expected_late_fee: 5000,
  package_consent: true,
  request_key: randomUUID(),
  ...extra,
});
async function coupon(extra: object = {}) {
  return cmd("coupon", {
    id: "",
    code: "BELLEZA10",
    discount_type: "percent",
    value: 10,
    starts_at: when(-1),
    ends_at: when(30),
    service_ids: [service],
    active: true,
    max_uses: null,
    ...extra,
  });
}
async function count(table: string) {
  return Number(
    (await db.pg.query<{ n: number }>(`select count(*)::int n from ${table}`))
      .rows[0].n,
  );
}
before(async () => {
  db = await initializeLocal();
});
after(async () => {
  await db.pg.close();
});
beforeEach(async () => {
  await db.pg.exec(
    "truncate appointment,customer,coupon,schedule_block cascade; update business_hours set opens='00:00',closes='23:59',active=true; update service set session_count=1,duration_minutes=60,buffer_minutes=15;",
  );
  await db.pg.query(
    "update service set price=60000,session_count=3,min_interval_days=15,package_horizon_days=180,reschedule_free_hours=48,late_reschedule_fee=5000,session_policy='Política guardada' where id=$1",
    [service],
  );
});

test("Paquete: todas las sesiones, un pago y un uso del cupón; el panel no duplica el total", async () => {
  await coupon();
  const r = await cmd(
    "book",
    booking(undefined, { coupon_code: "belleza10", expected_total: 54000 }),
    false,
  );
  assert.equal(await count("appointment"), 3);
  assert.equal(await count("payment"), 1);
  assert.equal(await count("service_booking"), 1);
  const data = await db.rpc<AdminData>("app_admin");
  assert.equal(data.appointments.length, 3);
  assert.equal(uniquePayments(data.appointments).length, 1);
  assert.equal(uniquePayments(data.appointments)[0].payment_amount, 54000);
  assert.equal(uniquePayments(data.appointments)[0].id, r.id);
  assert.equal(data.coupons![0].used_count, 1);
  assert.equal(data.appointments[2].booking_id, r.booking_id);
  const own = await db.rpc<Appointment[]>("app_phone", { p_phone: phone });
  assert.equal(own[0].session_count, 3);
  assert.equal(own[0].package_policy, "Política guardada");
});
test("Paquete: intervalo inválido revierte citas, clienta, pago y uso del cupón", async () => {
  await coupon();
  await assert.rejects(
    cmd(
      "book",
      booking([3, 17, 33], { coupon_code: "BELLEZA10", expected_total: 54000 }),
      false,
    ),
    /separación/,
  );
  for (const t of ["appointment", "customer", "payment", "service_booking"])
    assert.equal(await count(t), 0);
});
test("Paquete: conflicto en una sesión posterior revierte todo el nuevo paquete", async () => {
  await cmd("book", {
    service_id: single,
    starts_at: when(18),
    name: "Cita existente",
    phone,
  });
  await assert.rejects(cmd("book", booking(), false), /disponible/);
  assert.equal(await count("appointment"), 1);
  assert.equal(await count("service_booking"), 1);
});
test("Paquete: segunda sesión más allá de 60 días; primera dentro del plazo general", async () => {
  await db.pg.query("update service set min_interval_days=30 where id=$1", [
    service,
  ]);
  await cmd("book", booking([3, 63, 123], { expected_interval: 30 }), false);
  assert.equal(await count("appointment"), 3);
  await assert.rejects(
    cmd("book", booking([65, 95, 125], { expected_interval: 30 }), false),
    /primera sesión/,
  );
  await assert.rejects(
    cmd("book", booking([4, 64, 184], { expected_interval: 30 }), false),
    /disponible/,
  );
});
test("Paquete: no confirma sin aceptar condiciones o con condiciones antiguas", async () => {
  await assert.rejects(
    cmd("book", booking(undefined, { package_consent: false }), false),
    /acepta/,
  );
  await assert.rejects(
    cmd("book", booking(undefined, { expected_late_fee: 1 }), false),
    /condiciones/,
  );
  assert.equal(await count("appointment"), 0);
});
test("Cupón: servicios seleccionados, vigencia y activación validados en servidor", async () => {
  await coupon({ service_ids: [single] });
  await assert.rejects(
    cmd(
      "book",
      booking(undefined, { coupon_code: "BELLEZA10", expected_total: 54000 }),
      false,
    ),
    /no aplica/,
  );
  await db.pg.exec("update coupon set active=false");
  await assert.rejects(
    db.rpc("coupon_quote", { p_service: single, p_code: "BELLEZA10" }),
    /desactivado/,
  );
  await db.pg.exec(
    "update coupon set active=true,ends_at=now()-interval '1 minute',starts_at=now()-interval '2 days'",
  );
  await assert.rejects(
    db.rpc("coupon_quote", { p_service: single, p_code: "BELLEZA10" }),
    /vigente/,
  );
});
test("Cupón: monto fijo no produce total negativo y porcentaje redondea a colones", async () => {
  await coupon({ discount_type: "fixed", value: 90000 });
  let q = await db.rpc<any>("coupon_quote", {
    p_service: service,
    p_code: "BELLEZA10",
  });
  assert.equal(q.total, 0);
  await db.pg.exec(
    "update coupon set discount_type='percent',value=13; update service set price=60001",
  );
  q = await db.rpc<any>("coupon_quote", {
    p_service: service,
    p_code: "BELLEZA10",
  });
  assert.equal(q.discount, 7800);
  assert.equal(q.total, 52201);
});
test("Cupón: cambia o vence después de aplicar; no reserva con un total distinto", async () => {
  await coupon();
  await db.pg.exec("update coupon set value=20");
  await assert.rejects(
    cmd(
      "book",
      booking(undefined, { coupon_code: "BELLEZA10", expected_total: 54000 }),
      false,
    ),
    /descuento cambió/,
  );
  assert.equal(await count("appointment"), 0);
});
test("Cupón: último uso concurrente admite solo una reserva", async () => {
  await coupon({ max_uses: 1 });
  const results = await Promise.allSettled([
    cmd(
      "book",
      booking(undefined, { coupon_code: "BELLEZA10", expected_total: 54000 }),
      false,
    ),
    cmd(
      "book",
      booking([4, 19, 34], { coupon_code: "BELLEZA10", expected_total: 54000 }),
      false,
    ),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await count("service_booking"), 1);
  assert.equal(await count("appointment"), 3);
});
test("Reserva: reintentar la misma solicitud no duplica sesiones ni consume el cupón otra vez", async () => {
  await coupon({ max_uses: 1 });
  const body = booking(undefined, {
    coupon_code: "BELLEZA10",
    expected_total: 54000,
  });
  const first = await cmd("book", body, false);
  const retry = await cmd("book", body, false);
  assert.equal(first.id, retry.id);
  assert.equal(await count("appointment"), 3);
  await assert.rejects(
    cmd("book", { ...body, phone: "50688886666" }, false),
    /solicitud/,
  );
});
test("Paquete: snapshots de precio, tiempo, políticas e intervalo se conservan", async () => {
  const r = await cmd("book", booking(), false);
  await db.pg.query(
    "update service set price=90000,duration_minutes=120,buffer_minutes=0,min_interval_days=30,reschedule_free_hours=96,session_policy='Nueva' where id=$1",
    [service],
  );
  await cmd("reschedule", { id: r.id, phone, starts_at: when(2) }, false);
  const own = await db.rpc<Appointment[]>("app_phone", { p_phone: phone });
  const first = own.find((a) => a.id === r.id)!;
  assert.equal(first.price, 60000);
  assert.equal(first.duration_minutes, 60);
  assert.equal(first.min_interval_days, 15);
  assert.equal(first.package_policy, "Política guardada");
});
test("Reprogramación tardía: aceptación, cargo separado, reintento sin duplicado y pago manual", async () => {
  const r = await cmd("book", booking([1, 25, 50]), false);
  await assert.rejects(
    cmd("reschedule", { id: r.id, phone, starts_at: when(2) }, false),
    /Acepta el cargo/,
  );
  assert.equal(await count("session_charge"), 0);
  await cmd(
    "reschedule",
    { id: r.id, phone, starts_at: when(2), accept_late_fee: true },
    false,
  );
  await cmd(
    "reschedule",
    { id: r.id, phone, starts_at: when(2), accept_late_fee: true },
    false,
  );
  assert.equal(await count("session_charge"), 1);
  const data = await db.rpc<AdminData>("app_admin");
  const charge = data.charges![0];
  assert.equal(charge.amount, 5000);
  assert.equal(data.appointments[0].payment_amount, 60000);
  await cmd("charge_payment", {
    id: charge.id,
    status: "paid",
    method: "SINPE",
  });
  assert.equal(await count("session_charge_history"), 1);
});
test("Reprogramación: no cobra si falla el intervalo; cambio por anfitriona no genera cargo", async () => {
  const r = await cmd("book", booking([1, 16, 31]), false);
  await assert.rejects(
    cmd(
      "reschedule",
      { id: r.id, phone, starts_at: when(2), accept_late_fee: true },
      false,
    ),
    /separación/,
  );
  assert.equal(await count("session_charge"), 0);
  await cmd("reschedule", { id: r.id, starts_at: when(1, "12:00") });
  assert.equal(await count("session_charge"), 0);
});
test("Paquete: ausencia pierde la sesión y conserva las demás; no permite recuperarla", async () => {
  const r = await cmd("book", booking(), false);
  await cmd("status", { id: r.id, status: "no_show" });
  await assert.rejects(
    cmd("reschedule", { id: r.id, phone, starts_at: when(2) }, false),
    /no se puede/,
  );
  assert.equal(
    (await db.rpc<Appointment[]>("app_phone", { p_phone: phone })).filter(
      (a) => a.status === "confirmed",
    ).length,
    2,
  );
});
test("Paquete: cancelar una sesión libera solo su fecha y conserva el pago compartido", async () => {
  const r = await cmd("book", booking(), false);
  await cmd("payment", {
    id: r.appointment_ids[2],
    status: "paid",
    method: "Efectivo",
  });
  await cmd("cancel", { id: r.id, phone }, false);
  const data = await db.rpc<AdminData>("app_admin");
  assert.equal(
    data.appointments.filter((a) => a.status === "confirmed").length,
    2,
  );
  assert.equal(uniquePayments(data.appointments).length, 1);
  assert.equal(data.appointments[1].payment_status, "paid");
  const slots = await db.pg.query<{ starts_at: Date }>(
    "select * from available_slots($1,$2)",
    [service, addDays(localDay(), 3)],
  );
  assert.ok(
    slots.rows.some((a) => +new Date(a.starts_at) === +new Date(when(3))),
  );
});
test("Privacidad: no publica cupones; exige administración y activa RLS en tablas nuevas", async () => {
  await coupon();
  assert.equal("coupons" in (await db.rpc<any>("app_public")), false);
  await assert.rejects(
    cmd("coupon", { id: "", code: "MAL", service_ids: [service] }, false),
    /Acceso privado/,
  );
  const tables = await db.pg.query<{ relrowsecurity: boolean }>(
    "select relrowsecurity from pg_class where relname in ('coupon','coupon_service','service_booking','session_charge','session_charge_history')",
  );
  assert.equal(tables.rows.length, 5);
  assert.ok(tables.rows.every((t) => t.relrowsecurity));
});
test("Migración 004 repetible conserva citas, pago y configuración del paquete", async () => {
  const r = await cmd("book", booking(), false);
  const sql = await readFile(
    "supabase/migrations/004_packages_coupons.sql",
    "utf8",
  );
  await db.pg.exec(sql);
  await db.pg.exec(sql);
  assert.equal(await count("appointment"), 3);
  assert.equal(await count("payment"), 1);
  const data = await db.rpc<AdminData>("app_admin");
  assert.equal(data.appointments[0].booking_id, r.booking_id);
  assert.equal(data.services.find((s) => s.id === service)!.session_count, 3);
});
test("Validación: rechaza cupón sin servicios y porcentaje superior a 100", () => {
  const body = {
    id: "",
    code: "BIENVENIDA",
    discount_type: "percent",
    value: 101,
    starts_at: when(0),
    ends_at: when(5),
    max_uses: null,
    active: true,
    service_ids: [service],
  };
  assert.equal(commandSchemas.coupon.safeParse(body).success, false);
  assert.equal(
    commandSchemas.coupon.safeParse({ ...body, value: 10, service_ids: [] })
      .success,
    false,
  );
});
test("Recargo: 48 horas exactas son gratis; un instante menos cobra", () => {
  const now = +new Date("2026-11-23T10:00:00-06:00");
  const a = {
    session_count: 3,
    status: "confirmed",
    starts_at: new Date(now + 48 * 3600000).toISOString(),
    reschedule_free_hours: 48,
    late_reschedule_fee: 5000,
  } as Appointment;
  assert.equal(lateFee(a, now), 0);
  assert.equal(lateFee(a, now + 1), 5000);
});

test("Migración desde 003: conserva citas individuales, clienta, pago y preparación", async () => {
  const old = new PGlite({ extensions: { btree_gist } });
  await old.waitReady;
  try {
    for (const file of [
      "supabase/migrations/001_schema.sql",
      "supabase/seed.sql",
      "supabase/migrations/003_service_buffer.sql",
    ])
      await old.exec(await readFile(file, "utf8"));
    await old.query("update service set buffer_minutes=15 where id=$1", [
      single,
    ]);
    const body = {
      service_id: single,
      starts_at: when(3, "18:00"),
      name: "Cita anterior a paquetes",
      phone,
    };
    const r = await old.query<{ value: { id: string } }>(
      "select app_command('book',$1::jsonb,true) value",
      [JSON.stringify(body)],
    );
    const id = r.rows[0].value.id;
    await old.query("select app_command('payment',$1::jsonb,true)", [
      JSON.stringify({ id, status: "paid", method: "SINPE" }),
    ]);
    const migration = await readFile(
      "supabase/migrations/004_packages_coupons.sql",
      "utf8",
    );
    await old.exec(migration);
    const data = (
      await old.query<{ value: AdminData }>("select app_admin() value")
    ).rows[0].value;
    assert.equal(data.appointments.length, 1);
    assert.equal(data.appointments[0].id, id);
    assert.equal(data.appointments[0].payment_status, "paid");
    assert.equal(data.appointments[0].session_count, 1);
    assert.equal(data.appointments[0].buffer_minutes, 15);
    assert.equal(data.customers[0].phone, phone);
    await old.query("select app_command('reschedule',$1::jsonb,false)", [
      JSON.stringify({ id, phone, starts_at: when(4, "18:00") }),
    ]);
  } finally {
    await old.close();
  }
});

test("PostgreSQL protege el intervalo incluso por actualización SQL directa", async () => {
  const r = await cmd("book", booking(), false);
  await assert.rejects(
    db.pg.query(
      "update appointment set starts_at=$1,ends_at=$1::timestamptz+interval '60 minutes' where id=$2",
      [when(5), r.id],
    ),
    /separación/,
  );
  const a = (
    await db.pg.query<{ starts_at: Date }>(
      "select starts_at from appointment where id=$1",
      [r.id],
    )
  ).rows[0];
  assert.equal(+new Date(a.starts_at), +new Date(when(3)));
});
