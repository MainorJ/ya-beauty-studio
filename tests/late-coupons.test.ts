import { before, beforeEach, after, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { initializeLocal, type LocalDatabase } from "../src/lib/database";
import { addDays, localDay } from "../src/lib/format";
import type { AdminData, Appointment, CouponQuote } from "../src/lib/types";

const service = "44444444-4444-4444-8444-444444444406";
const other = "44444444-4444-4444-8444-444444444405";
const phone = "50688887777";
const when = (d: number) => `${addDays(localDay(), d)}T10:00:00-06:00`;
let db: LocalDatabase;
const cmd = (action: string, data: object, admin = true) =>
  db.rpc<any>("app_command", {
    p_action: action,
    p_data: data,
    p_admin: admin,
  });
const book = (day = 3, extra: object = {}) =>
  cmd("book", {
    service_id: service,
    starts_at: when(day),
    name: "Cupón posterior",
    phone,
    ...extra,
  });
const coupon = (extra: object = {}) =>
  cmd("coupon", {
    id: "",
    code: "BELLEZA10",
    discount_type: "percent",
    value: 10,
    starts_at: when(-1),
    ends_at: when(30),
    active: true,
    max_uses: null,
    service_ids: [service],
    ...extra,
  });
const quote = (id: string, code = "BELLEZA10", identity = phone) =>
  db.rpc<CouponQuote>("appointment_coupon_quote", {
    p_id: id,
    p_code: code,
    p_phone: identity,
    p_admin: false,
  });
const apply = (id: string, extra: object = {}, admin = false) =>
  cmd(
    "apply_coupon",
    { id, phone, coupon_code: "BELLEZA10", expected_total: 10800, ...extra },
    admin,
  );
const admin = () => db.rpc<AdminData>("app_admin");
before(async () => {
  db = await initializeLocal();
});
after(async () => {
  await db.pg.close();
});
beforeEach(async () => {
  await db.pg.exec(
    "truncate appointment,customer,coupon,schedule_block cascade; update business_hours set opens='00:00',closes='23:59',active=true; update service set session_count=1,duration_minutes=60,buffer_minutes=0,active=true;",
  );
  await db.pg.query("update service set price=12000 where id=$1", [service]);
});

test("Cupón posterior usa el precio acordado y conserva cita, horario y pago único", async () => {
  const a = await book();
  await coupon();
  const initial = (await admin()).appointments[0];
  await db.pg.query("update service set price=30000,active=false where id=$1", [
    service,
  ]);
  assert.equal((await quote(a.id)).total, 10800);
  await apply(a.id);
  const d = await admin(),
    updated = d.appointments[0];
  assert.equal(updated.id, initial.id);
  assert.equal(updated.starts_at, initial.starts_at);
  assert.equal(updated.payment_id, initial.payment_id);
  assert.equal(updated.payment_amount, 10800);
  assert.equal(updated.price, 10800);
  assert.equal(updated.subtotal, 12000);
  assert.equal(updated.coupon_code, "BELLEZA10");
  assert.equal(updated.coupon_eligible, false);
  assert.equal(d.coupons![0].used_count, 1);
  const own = await db.rpc<Appointment[]>("app_phone", { p_phone: phone });
  assert.equal(own[0].payment_status, "pending");
  assert.equal(own[0].price, 10800);
  const audit = d.history.find((h) => h.action === "coupon_applied")!;
  assert.equal(audit.actor, "phone");
  assert.deepEqual(
    audit.details && [audit.details.old_total, audit.details.total],
    [12000, 10800],
  );
  assert.equal((await db.pg.query("select * from payment")).rows.length, 1);
});

test("Cupón posterior comprueba teléfono, total revisado y elegibilidad del servicio", async () => {
  const a = await book();
  await coupon();
  await assert.rejects(
    quote(a.id, "BELLEZA10", "50688881111"),
    /No encontramos/,
  );
  await assert.rejects(apply(a.id, { phone: "50688881111" }), /No encontramos/);
  await assert.rejects(apply(a.id, { expected_total: 1 }), /descuento cambió/);
  await assert.rejects(
    apply(a.id, { expected_total: undefined }),
    /descuento cambió/,
  );
  const c = (await admin()).coupons![0];
  await coupon({ ...c, service_ids: [other] });
  await assert.rejects(apply(a.id), /no aplica/);
  assert.equal((await admin()).appointments[0].price, 12000);
  assert.equal(
    (await admin()).history.filter((h) => h.action === "coupon_applied").length,
    0,
  );
});

test("Cupones vencidos, desactivados o modificados se revisan otra vez al guardar", async () => {
  const a = await book();
  await coupon();
  const c = (await admin()).coupons![0];
  await quote(a.id);
  await coupon({ ...c, active: false });
  await assert.rejects(apply(a.id), /desactivado/);
  await coupon({ ...c, ends_at: when(-1), starts_at: when(-2) });
  await assert.rejects(apply(a.id), /vigente/);
  await coupon({ ...c, value: 20 });
  await assert.rejects(apply(a.id), /descuento cambió/);
  assert.equal((await admin()).appointments[0].payment_amount, 12000);
  assert.equal((await admin()).coupons![0].used_count, 0);
});

test("Doble envío es idempotente y no acumula un segundo cupón", async () => {
  const a = await book();
  await coupon();
  await Promise.all([apply(a.id), apply(a.id)]);
  await coupon({ code: "OTRO20", value: 20 });
  await assert.rejects(
    apply(a.id, { coupon_code: "OTRO20", expected_total: 9600 }),
    /acumular/,
  );
  const d = await admin();
  assert.equal(d.coupons!.find((c) => c.code === "BELLEZA10")!.used_count, 1);
  assert.equal(
    d.history.filter((h) => h.action === "coupon_applied").length,
    1,
  );
  assert.equal(
    (await db.pg.query("select * from payment_history")).rows.length,
    1,
  );
});

test("Cupo compartido por descuento posterior y reserva nueva: solo una consume el último uso", async () => {
  const a = await book();
  await coupon({ max_uses: 1 });
  const result = await Promise.allSettled([
    apply(a.id),
    book(4, { coupon_code: "BELLEZA10", expected_total: 10800 }),
  ]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    String(
      (result.find((r) => r.status === "rejected") as PromiseRejectedResult)
        .reason,
    ),
    /agotó/,
  );
  assert.equal((await admin()).coupons![0].used_count, 1);
});

test("No modifica pagos pagados, citas canceladas, atendidas, ausentes o ya iniciadas", async () => {
  const a = await book();
  await coupon();
  await cmd("payment", { id: a.id, status: "paid", method: "SINPE" });
  await assert.rejects(apply(a.id), /pendiente de pago/);
  assert.equal((await admin()).appointments[0].payment_amount, 12000);
  await cmd("payment", { id: a.id, status: "pending", method: "" });
  for (const status of ["cancelled", "completed", "no_show"]) {
    await db.pg.query("update appointment set status=$1 where id=$2", [
      status,
      a.id,
    ]);
    await assert.rejects(apply(a.id), /antes de comenzar/);
  }
  await db.pg.query(
    "update appointment set status='confirmed',starts_at=now()-interval '1 hour',ends_at=now() where id=$1",
    [a.id],
  );
  await assert.rejects(apply(a.id), /antes de comenzar/);
  assert.equal((await admin()).coupons![0].used_count, 0);
});

test("Paquete actualiza todas las sesiones y un solo pago; no descuenta paquetes ya comenzados", async () => {
  await db.pg.query(
    "update service set session_count=3,min_interval_days=15 where id=$1",
    [service],
  );
  const a = await book(3, { starts_at_list: [3, 18, 33].map(when) });
  await coupon();
  const sessions = (await admin()).appointments;
  await apply(sessions[1].id);
  const d = await admin();
  assert.ok(
    d.appointments.every(
      (s) =>
        s.package_total === 10800 &&
        s.price === 10800 &&
        s.payment_amount === 10800,
    ),
  );
  assert.equal((await db.pg.query("select * from payment")).rows.length, 1);
  assert.equal(d.coupons![0].used_count, 1);
  const b = await book(4, { starts_at_list: [4, 19, 34].map(when) });
  await cmd("status", { id: b.id, status: "completed" });
  const next = (await admin()).appointments.find(
    (s) => s.booking_id === b.booking_id && s.session_number === 2,
  )!;
  await assert.rejects(apply(next.id), /antes de comenzar/);
  assert.equal(
    (await admin()).appointments.find((s) => s.id === b.id)!.package_total,
    12000,
  );
});

test("Descuento fijo se limita al total; la anfitriona también puede añadirlo después", async () => {
  const a = await book();
  await coupon({ discount_type: "fixed", value: 50000 });
  assert.equal((await quote(a.id)).total, 0);
  await apply(a.id, { phone: undefined, expected_total: 0 }, true);
  const d = await admin();
  assert.equal(d.appointments[0].payment_amount, 0);
  assert.equal(d.appointments[0].payment_status, "pending");
  assert.equal(
    d.history.find((h) => h.action === "coupon_applied")!.actor,
    "admin",
  );
});

test("Migración repetible desde 004 conserva pagos y permite descontar citas anteriores sin booking_id", async () => {
  const old = new PGlite({ extensions: { btree_gist } });
  await old.waitReady;
  try {
    for (const file of [
      "001_schema.sql",
      "seed",
      "003_service_buffer.sql",
      "004_packages_coupons.sql",
    ])
      await old.exec(
        await readFile(
          file === "seed" ? "supabase/seed.sql" : `supabase/migrations/${file}`,
          "utf8",
        ),
      );
    await old.exec(
      "update business_hours set opens='00:00',closes='23:59',active=true",
    );
    const r = await old.query<any>(
      "select app_command_legacy('book',$1,true) value",
      [
        JSON.stringify({
          service_id: service,
          starts_at: when(3),
          name: "Anterior",
          phone,
        }),
      ],
    );
    const id = r.rows[0].value.id;
    const payment = (
      await old.query<any>("select * from payment where appointment_id=$1", [
        id,
      ])
    ).rows[0];
    const migration = await readFile(
      "supabase/migrations/006_late_coupons.sql",
      "utf8",
    );
    await old.exec(migration);
    await old.exec(migration);
    await old.query("select app_command('coupon',$1,true)", [
      JSON.stringify({
        id: "",
        code: "ANTERIOR",
        discount_type: "percent",
        value: 10,
        starts_at: when(-1),
        ends_at: when(30),
        service_ids: [service],
        active: true,
      }),
    ]);
    const q = (
      await old.query<any>(
        "select appointment_coupon_quote($1,'ANTERIOR',$2,false) value",
        [id, phone],
      )
    ).rows[0].value;
    await old.query("select app_command('apply_coupon',$1,false)", [
      JSON.stringify({
        id,
        phone,
        coupon_code: "ANTERIOR",
        expected_total: q.total,
      }),
    ]);
    const updated = (
      await old.query<any>("select * from payment where appointment_id=$1", [
        id,
      ])
    ).rows[0];
    assert.equal(updated.id, payment.id);
    assert.equal(updated.amount, q.total);
    assert.equal((await old.query("select * from customer")).rows.length, 1);
    await old.exec(
      "create role anon; create role authenticated; create role service_role;",
    );
    await old.exec(migration);
    for (const role of ["anon", "authenticated"]) {
      const r = await old.query<any>(
        "select has_function_privilege($1,'appointment_coupon_quote(uuid,text,text,boolean)','execute') allowed",
        [role],
      );
      assert.equal(r.rows[0].allowed, false);
    }
  } finally {
    await old.close();
  }
});
