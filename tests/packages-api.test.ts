import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { GET, POST } from "../src/app/api/[...path]/route";
import { initializeLocal } from "../src/lib/database";
import { addDays, localDay } from "../src/lib/format";
import type { Service } from "../src/lib/types";

test("API local: configurar paquete y cupón, cotizar, reservar todas las sesiones y actualizar un solo pago", async () => {
  const db = await initializeLocal();
  process.env.APP_DEMO_MODE = "true";
  globalThis.beautyDatabase = Promise.resolve(db);
  let cookie = "";
  async function call(route: string, body?: object, auth = false) {
    const req = new NextRequest(`https://qa.local/api/${route}`, {
      method: body ? "POST" : "GET",
      headers: {
        host: "qa.local",
        origin: "https://qa.local",
        ...(body ? { "content-type": "application/json" } : {}),
        ...(auth ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const res = await (body ? POST : GET)(req, {
      params: Promise.resolve({ path: [route.split("?")[0]] }),
    });
    return { status: res.status, data: await res.json(), headers: res.headers };
  }
  const command = (action: string, data: object, auth = true) =>
    call("command", { action, data }, auth);
  try {
    const login = await call("login", { pin: "48271635" });
    assert.equal(login.status, 200);
    cookie = login.headers.get("set-cookie")!.split(";")[0];
    const initial = await call("public");
    const s = initial.data.services.find((s: Service) =>
      s.name.startsWith("Hydra"),
    );
    const config = {
      ...s,
      session_count: 3,
      min_interval_days: 15,
      package_horizon_days: 180,
      reschedule_free_hours: 48,
      late_reschedule_fee: 5000,
      session_policy:
        "Sin menores. Reprogramación 48 horas. Ausencia pierde sesión.",
    };
    assert.equal((await command("service", config, false)).status, 401);
    const saved = await command("service", config);
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    const coupon = {
      id: "",
      code: "HYDRA10",
      discount_type: "percent",
      value: 10,
      service_ids: [s.id],
      starts_at: `${addDays(localDay(), -1)}T00:00:00-06:00`,
      ends_at: `${addDays(localDay(), 30)}T23:59:00-06:00`,
      max_uses: null,
      active: true,
    };
    assert.equal((await command("coupon", coupon, false)).status, 401);
    assert.equal((await command("coupon", coupon)).status, 200);
    const quote = await call("coupon", { service_id: s.id, code: "hydra10" });
    assert.equal(quote.status, 200, JSON.stringify(quote.data));
    assert.equal(quote.data.total, 10800);
    const dates = [3, 18, 33].map(
      (n) => `${addDays(localDay(), n)}T18:00:00-06:00`,
    );
    const body = {
      service_id: s.id,
      starts_at: dates[0],
      starts_at_list: dates,
      request_key: randomUUID(),
      name: "Prueba API Paquete",
      phone: "88883322",
      email: "",
      consent: true,
      expected_price: s.price,
      expected_duration: s.duration_minutes,
      expected_sessions: 3,
      coupon_code: "HYDRA10",
      expected_total: 10800,
      package_consent: true,
      expected_policy: config.session_policy,
      expected_interval: 15,
      expected_free_hours: 48,
      expected_late_fee: 5000,
    };
    const booked = await command("book", body, false);
    assert.equal(booked.status, 200, JSON.stringify(booked.data));
    assert.equal((await command("book", body, false)).data.id, booked.data.id);
    const own = await call("phone", { phone: body.phone });
    assert.equal(own.data.length, 3);
    assert.equal(own.data[0].package_total, 10800);
    const admin = await call("admin", undefined, true);
    assert.equal(admin.data.coupons[0].used_count, 1);
    const payment = await command("payment", {
      id: own.data[0].id,
      status: "paid",
      method: "SINPE",
    });
    assert.equal(payment.status, 200);
    const updated = await call("admin", undefined, true);
    assert.equal(updated.data.week_availability.length, 7);
    assert.ok(
      updated.data.week_availability.every(
        (day: object) => Object.keys(day).length === 2,
      ),
    );
    // Compare the aggregate against PostgreSQL, rather than duplicating its math.
    for (const day of updated.data.week_availability.filter(
      (d: { date: string }) => d.date > localDay(),
    )) {
      let hasSpace = false;
      for (const item of updated.data.services.filter(
        (s: Service) => s.active,
      )) {
        const slots = await db.pg.query(
          "select * from available_slots($1,$2,null,false)",
          [item.id, day.date],
        );
        if (slots.rows.length) {
          hasSpace = true;
          break;
        }
      }
      assert.equal(
        day.status === "available",
        hasSpace,
        `Disponibilidad SQL del ${day.date}`,
      );
    }
    assert.ok(
      updated.data.appointments.every((a: any) => a.payment_status === "paid"),
    );
    const forbidden = await command(
      "charge_payment",
      { id: randomUUID(), status: "paid", method: "" },
      false,
    );
    assert.equal(forbidden.status, 401);
  } finally {
    globalThis.beautyDatabase = undefined;
    await db.pg.close();
  }
});
