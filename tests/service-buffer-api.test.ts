import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET, POST } from "../src/app/api/[...path]/route";
import { initializeLocal } from "../src/lib/database";
import { addDays, localDay } from "../src/lib/format";

test("API: editar preparación con sesión y reservar, reprogramar y cancelar por teléfono", async () => {
  const db = await initializeLocal();
  process.env.APP_DEMO_MODE = "true";
  globalThis.beautyDatabase = Promise.resolve(db);
  let cookie = "";
  async function call(route: string, body?: object, auth = false) {
    const url = `https://qa.local/api/${route}`;
    const request = new NextRequest(url, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        host: "qa.local",
        origin: "https://qa.local",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(auth ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const context = {
      params: Promise.resolve({ path: [route.split("?")[0]] }),
    };
    const response = await (body === undefined ? GET : POST)(request, context);
    return {
      status: response.status,
      data: await response.json(),
      headers: response.headers,
    };
  }
  async function command(action: string, data: object, auth = true) {
    const response = await call("command", { action, data }, auth);
    assert.equal(response.status, 200, JSON.stringify(response.data));
    return response.data;
  }
  try {
    const login = await call("login", { pin: "48271635" });
    assert.equal(login.status, 200);
    assert.match(login.headers.get("set-cookie")!, /HttpOnly/i);
    cookie = login.headers.get("set-cookie")!.split(";")[0];
    const initial = await call("public");
    const service = initial.data.services.find(
      (s: { name: string }) => s.name === "Lifting de Pestañas",
    );
    const invalid = await call(
      "command",
      { action: "service", data: { ...service, buffer_minutes: -1 } },
      true,
    );
    assert.equal(invalid.status, 400);
    const forbidden = await call("command", {
      action: "service",
      data: { ...service, buffer_minutes: 15 },
    });
    assert.equal(forbidden.status, 401);
    await command("service", { ...service, buffer_minutes: 15 });
    const catalog = await call("public");
    assert.equal(
      catalog.data.services.find((s: { id: string }) => s.id === service.id)
        .buffer_minutes,
      15,
    );
    let day = addDays(localDay(), 2);
    while ([0, 6].includes(new Date(`${day}T12:00:00-06:00`).getUTCDay()))
      day = addDays(day, 1);
    const start = `${day}T18:00:00-06:00`;
    const phone = "88883344";
    const appointment = await command(
      "book",
      {
        service_id: service.id,
        starts_at: start,
        name: "Prueba API de preparación",
        phone,
        consent: true,
        expected_price: service.price,
        expected_duration: service.duration_minutes,
      },
      false,
    );
    const after = await call(`availability?service=${service.id}&day=${day}`);
    assert.equal(after.status, 200);
    const contains = (time: string) =>
      after.data.some(
        (s: { starts_at: string }) =>
          +new Date(s.starts_at) === +new Date(`${day}T${time}:00-06:00`),
      );
    assert.equal(contains("19:00"), false);
    assert.equal(contains("19:15"), true);
    await command("service", { ...service, buffer_minutes: 45 });
    const rescheduleSlots = await call(
      `availability?service=${service.id}&day=${day}&exclude=${appointment.id}&phone=${phone}`,
    );
    assert.equal(rescheduleSlots.status, 200);
    const next = `${day}T20:45:00-06:00`;
    assert.ok(
      rescheduleSlots.data.some(
        (s: { starts_at: string }) =>
          +new Date(s.starts_at) === +new Date(next),
      ),
    );
    await command(
      "reschedule",
      { id: appointment.id, phone, starts_at: next },
      false,
    );
    const admin = await call("admin", undefined, true);
    const stored = admin.data.appointments.find(
      (a: { id: string }) => a.id === appointment.id,
    );
    assert.equal(stored.buffer_minutes, 15);
    assert.equal(
      +new Date(stored.occupied_until),
      +new Date(`${day}T22:00:00-06:00`),
    );
    await command("cancel", { id: appointment.id, phone }, false);
    const final = await call(`availability?service=${service.id}&day=${day}`);
    assert.ok(
      final.data.some(
        (s: { starts_at: string }) =>
          +new Date(s.starts_at) === +new Date(start),
      ),
    );
  } finally {
    globalThis.beautyDatabase = undefined;
    await db.pg.close();
  }
});
