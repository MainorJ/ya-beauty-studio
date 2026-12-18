import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET, POST } from "../src/app/api/[...path]/route";
import { initializeLocal } from "../src/lib/database";
import { addDays, localDay } from "../src/lib/format";

test("API: clienta aplica después de reservar; anfitriona registra con cupón y el servidor protege importes y pagos", async () => {
  const db = await initializeLocal();
  process.env.APP_DEMO_MODE = "true";
  globalThis.beautyDatabase = Promise.resolve(db);
  let cookie = "";
  const when = (d: number) => `${addDays(localDay(), d)}T10:00:00-06:00`;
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
    const r = await (body ? POST : GET)(req, {
      params: Promise.resolve({ path: [route] }),
    });
    return { status: r.status, data: await r.json(), headers: r.headers };
  }
  const cmd = (action: string, data: object, auth = false) =>
    call("command", { action, data }, auth);
  try {
    await db.pg.exec(
      "update business_hours set opens='00:00',closes='23:59',active=true;",
    );
    const login = await call("login", { pin: "48271635" });
    assert.equal(login.status, 200);
    cookie = login.headers.get("set-cookie")!.split(";")[0];
    const pub = await call("public");
    const s = pub.data.services.find((s: any) => s.name.startsWith("Hydra"));
    const promo = {
      id: "",
      code: "DESPUES10",
      discount_type: "percent",
      value: 10,
      starts_at: when(-1),
      ends_at: when(30),
      service_ids: [s.id],
      active: true,
      max_uses: null,
    };
    assert.equal((await cmd("coupon", promo, true)).status, 200);
    const booking = {
      service_id: s.id,
      starts_at: when(3),
      name: "Clienta API cupón",
      phone: "88883322",
      email: "",
      consent: true,
      expected_price: s.price,
      expected_duration: s.duration_minutes,
    };
    const a = await cmd("book", booking);
    assert.equal(a.status, 200, JSON.stringify(a.data));
    const query = {
      appointment_id: a.data.id,
      code: promo.code,
      phone: booking.phone,
    };
    assert.equal(
      (await call("coupon", { ...query, phone: undefined })).status,
      400,
    );
    assert.equal(
      (await call("coupon", { ...query, phone: "88881111" })).status,
      400,
    );
    const q = await call("coupon", query);
    assert.equal(q.status, 200, JSON.stringify(q.data));
    const data = {
      id: a.data.id,
      phone: booking.phone,
      coupon_code: promo.code,
      expected_total: q.data.total,
    };
    assert.equal(
      (await cmd("apply_coupon", { ...data, phone: undefined })).status,
      400,
    );
    assert.equal(
      (await cmd("apply_coupon", { ...data, phone: "88881111", p_admin: true }))
        .status,
      400,
    );
    assert.equal(
      (await cmd("apply_coupon", { ...data, expected_total: 1 })).status,
      400,
    );
    const applied = await cmd("apply_coupon", data);
    assert.equal(applied.status, 200, JSON.stringify(applied.data));
    assert.equal((await cmd("apply_coupon", data)).status, 200);
    const own = await call("phone", { phone: booking.phone });
    assert.equal(own.data[0].coupon_code, promo.code);
    assert.equal(own.data[0].payment_status, "pending");
    assert.equal(own.data[0].price, q.data.total);
    assert.equal(own.data[0].coupon_eligible, false);
    const manualQuote = await call("coupon", {
      service_id: s.id,
      code: promo.code,
    });
    const manual = await cmd(
      "book",
      {
        ...booking,
        starts_at: when(4),
        coupon_code: promo.code,
        expected_total: manualQuote.data.total,
      },
      true,
    );
    assert.equal(manual.status, 200, JSON.stringify(manual.data));
    const b = await cmd("book", { ...booking, starts_at: when(5) }, true);
    const adminQuote = await call(
      "coupon",
      { appointment_id: b.data.id, code: promo.code },
      true,
    );
    assert.equal(adminQuote.status, 200);
    assert.equal(
      (
        await cmd(
          "apply_coupon",
          {
            id: b.data.id,
            coupon_code: promo.code,
            expected_total: adminQuote.data.total,
          },
          true,
        )
      ).status,
      200,
    );
    const paid = await cmd("book", { ...booking, starts_at: when(6) }, true);
    assert.equal(
      (
        await cmd(
          "payment",
          { id: paid.data.id, status: "paid", method: "SINPE" },
          true,
        )
      ).status,
      200,
    );
    assert.equal(
      (await cmd("apply_coupon", { ...data, id: paid.data.id }, true)).status,
      400,
    );
    const d = await call("admin", undefined, true);
    assert.equal(d.data.coupons[0].used_count, 3);
    assert.equal(
      d.data.appointments.find((x: any) => x.id === paid.data.id)
        .payment_amount,
      s.price,
    );
    assert.equal(d.headers.get("cache-control"), "no-store, private");
  } finally {
    globalThis.beautyDatabase = undefined;
    await db.pg.close();
  }
});
