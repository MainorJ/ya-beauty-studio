import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://127.0.0.1:3000";
let cookie = "";
let count = 0;
async function call(route, body, auth = false) {
  const r = await fetch(`${base}/api/${route}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(auth ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const b = await r.json();
  return { status: r.status, data: b, headers: r.headers };
}
function check(title, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      count++;
      console.log(`OK ${title}`);
    });
}
const pub = await call("public");
assert.equal(
  pub.data.demo,
  true,
  "Solo se permite ejecutar estas pruebas contra la demo local.",
);
const service = pub.data.services.find((s) => s.name === "Lifting de Pestañas");
const day = new Date(Date.now() + 5 * 86400000).toLocaleDateString("en-CA", {
  timeZone: "America/Costa_Rica",
});
const slots = (await call(`availability?service=${service.id}&day=${day}`))
  .data;
assert.ok(slots.length > 4);
const phone = "88882222";
const body = {
  service_id: service.id,
  starts_at: slots[0].starts_at,
  name: "Prueba HTTP · demostración",
  phone,
  email: "",
  consent: true,
  expected_price: service.price,
  expected_duration: service.duration_minutes,
};
let id;
await check(
  "API administrativa y edición del catálogo protegidas",
  async () => {
    assert.equal((await call("admin")).status, 401);
    assert.equal(
      (
        await call("command", {
          action: "category",
          data: { id: "", name: "No autorizada" },
        })
      ).status,
      401,
    );
  },
);
await check("PIN inválido no crea sesión", async () => {
  assert.notEqual((await call("login", { pin: "99999999" })).status, 200);
});
await check("Reserva simultánea HTTP crea una sola cita", async () => {
  const r = await Promise.all([
    call("command", { action: "book", data: body }),
    call("command", { action: "book", data: body }),
  ]);
  assert.equal(r.filter((x) => x.status === 200).length, 1);
  id = r.find((x) => x.status === 200).data.id;
});
await check(
  "Teléfono normalizado consulta y respuesta omite datos administrativos",
  async () => {
    const r = await call("phone", { phone: "+506 8888 2222" });
    assert.ok(r.data.some((a) => a.id === id));
    assert.equal("notes" in r.data[0], false);
    assert.equal("email" in r.data[0], false);
    assert.equal("phone" in r.data[0], false);
  },
);
await check("Precio desactualizado se rechaza antes de reservar", async () => {
  const r = await call("command", {
    action: "book",
    data: { ...body, starts_at: slots.at(-1).starts_at, expected_price: 1 },
  });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /precio/);
});
await check("La misma clienta reprograma sin autenticarse", async () => {
  const r = await call("command", {
    action: "reschedule",
    data: { id, phone, starts_at: slots.at(-1).starts_at },
  });
  assert.equal(r.status, 200);
});
await check(
  "PIN válido crea cookie HttpOnly y sesión administrativa",
  async () => {
    const r = await call("login", { pin: "48271635" });
    assert.equal(r.status, 200);
    const setCookie = r.headers.get("set-cookie");
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=strict/i);
    cookie = setCookie.split(";")[0];
    assert.equal((await call("admin", undefined, true)).status, 200);
  },
);
await check("Bloqueo ocupado devuelve alerta sin alterar reserva", async () => {
  const start = new Date(slots.at(-1).starts_at);
  const r = await call(
    "command",
    {
      action: "block",
      data: {
        starts_at: start.toISOString(),
        ends_at: new Date(+start + 3600000).toISOString(),
        reason: "Bloqueo HTTP de prueba",
      },
    },
    true,
  );
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Hay citas/);
});
await check("Completar y pagar son estados independientes", async () => {
  assert.equal(
    (
      await call(
        "command",
        { action: "status", data: { id, status: "completed" } },
        true,
      )
    ).status,
    200,
  );
  const d = (await call("admin", undefined, true)).data;
  const a = d.appointments.find((a) => a.id === id);
  assert.equal(a.status, "completed");
  assert.equal(a.payment_status, "pending");
});
await check("Reseña pública inmediatamente después de completar", async () => {
  const r = await call("command", {
    action: "review",
    data: {
      id,
      phone,
      rating: 5,
      comment: "Opinión de demostración, no corresponde a una visita real.",
      public_name: "Demo de prueba",
    },
  });
  assert.equal(r.status, 200);
  const p = (await call("public")).data;
  assert.ok(p.reviews.some((r) => r.public_name === "Demo de prueba"));
});
await check("Pago manual conserva historial y método", async () => {
  assert.equal(
    (
      await call(
        "command",
        { action: "payment", data: { id, status: "paid", method: "Efectivo" } },
        true,
      )
    ).status,
    200,
  );
  const d = (await call("admin", undefined, true)).data;
  assert.ok(d.payment_history.length > 0);
  assert.equal(
    d.appointments.find((a) => a.id === id).payment_method,
    "Efectivo",
  );
});
await check("Origen externo no puede ejecutar cambios", async () => {
  const r = await fetch(`${base}/api/command`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://otro-sitio.example",
    },
    body: JSON.stringify({ action: "cancel", data: { id, phone } }),
  });
  assert.equal(r.status, 403);
});
await check("Subida administrativa con validación de contenido", async () => {
  const { readFile } = await import("node:fs/promises");
  const form = new FormData();
  form.set(
    "file",
    new File([await readFile("public/images/logo.webp")], "demo.webp", {
      type: "image/webp",
    }),
  );
  const r = await fetch(`${base}/api/upload`, {
    method: "POST",
    headers: { cookie },
    body: form,
  });
  const b = await r.json();
  assert.equal(r.status, 200);
  assert.match(b.url, /^\/api\/media\//);
  assert.equal((await fetch(base + b.url)).status, 200);
});
await check("Cerrar sesión revoca el acceso", async () => {
  await call("logout", {}, true);
  assert.equal((await call("admin", undefined, true)).status, 401);
});
console.log(`${count} comprobaciones HTTP completadas.`);
