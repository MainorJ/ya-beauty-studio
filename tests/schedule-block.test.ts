import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET, POST } from "../src/app/api/[...path]/route";
import { initializeLocal } from "../src/lib/database";
import { addDays, localDay, withDateTimeSeconds } from "../src/lib/format";
import { commandSchemas } from "../src/lib/validation";

test("Bloqueos: normaliza los minutos de datetime-local sin cambiar hora ni zona", () => {
  const local = "2026-11-25T18:00";
  assert.equal(withDateTimeSeconds(local), "2026-11-25T18:00:00");
  assert.equal(withDateTimeSeconds(`${local}:30.125`), `${local}:30.125`);
  for (const offset of ["-06:00", "+02:00", "Z"]) {
    assert.equal(withDateTimeSeconds(local + offset), `${local}:00${offset}`);
    assert.equal(
      withDateTimeSeconds(`${local}:30${offset}`),
      `${local}:30${offset}`,
    );
  }
  for (const withSeconds of [false, true]) {
    const body = commandSchemas.block.parse({
      starts_at: `${withSeconds ? withDateTimeSeconds(local) : local}-06:00`,
      ends_at: `${withSeconds ? "2026-11-25T19:00:00" : "2026-11-25T19:00"}-06:00`,
      reason: "Descanso",
    });
    assert.equal(body.starts_at, "2026-11-25T18:00:00-06:00");
    assert.equal(+new Date(body.starts_at), +new Date("2026-11-26T00:00:00Z"));
    assert.equal(+new Date(body.ends_at) - +new Date(body.starts_at), 3600000);
  }
});

test("Bloqueos: sigue rechazando fechas imposibles, horas inválidas y final anterior", () => {
  const block = {
    starts_at: "2026-11-25T18:00-06:00",
    ends_at: "2026-11-25T19:00-06:00",
    reason: "Descanso",
  };
  for (const invalid of [
    "",
    "2026-02-30T18:00-06:00",
    "2026-11-25T25:00-06:00",
    "2026-11-25T18:00",
    "fecha inválida",
  ]) {
    const result = commandSchemas.block.safeParse({
      ...block,
      ends_at: invalid,
    });
    assert.equal(result.success, false);
    if (!result.success)
      assert.match(result.error.issues[0].message, /fecha y hora válidas/);
  }
  for (const ends_at of [block.starts_at, "2026-11-25T17:00-06:00"])
    assert.equal(
      commandSchemas.block.safeParse({ ...block, ends_at }).success,
      false,
    );
});

test("API: bloquear desde el formulario, proteger citas y desbloquear con sesión de anfitriona", async () => {
  const db = await initializeLocal();
  process.env.APP_DEMO_MODE = "true";
  globalThis.beautyDatabase = Promise.resolve(db);
  let cookie = "";
  async function call(route: string, body?: object, auth = false) {
    const request = new NextRequest(`https://qa.local/api/${route}`, {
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
  const command = (action: string, data: object, auth = true) =>
    call("command", { action, data }, auth);
  try {
    const login = await call("login", { pin: "48271635" });
    assert.equal(login.status, 200);
    cookie = login.headers.get("set-cookie")!.split(";")[0];
    let day = addDays(localDay(), 3);
    while ([0, 6].includes(new Date(`${day}T12:00:00-06:00`).getUTCDay()))
      day = addDays(day, 1);
    const service = "44444444-4444-4444-8444-444444444405";
    const rawBlock = {
      starts_at: `${day}T18:00-06:00`,
      ends_at: `${day}T19:00-06:00`,
      reason: "Descanso de prueba",
    };
    assert.equal((await command("block", rawBlock, false)).status, 401);
    assert.equal((await command("block", rawBlock)).status, 200);
    const admin = await call("admin", undefined, true);
    const block = admin.data.blocks.find(
      (b: { reason: string }) => b.reason === rawBlock.reason,
    );
    assert.ok(block);
    assert.equal(+new Date(block.ends_at), +new Date(`${day}T19:00:00-06:00`));
    const slots = await call(`availability?service=${service}&day=${day}`);
    assert.equal(slots.status, 200);
    assert.equal(
      slots.data.some(
        (s: { starts_at: string }) =>
          +new Date(s.starts_at) === +new Date(`${day}T18:00:00-06:00`),
      ),
      false,
    );
    assert.ok(
      slots.data.some(
        (s: { starts_at: string }) =>
          +new Date(s.starts_at) === +new Date(`${day}T19:00:00-06:00`),
      ),
    );
    assert.equal((await command("unblock", { id: block.id })).status, 200);
    const freed = await call(`availability?service=${service}&day=${day}`);
    assert.ok(
      freed.data.some(
        (s: { starts_at: string }) =>
          +new Date(s.starts_at) === +new Date(`${day}T18:00:00-06:00`),
      ),
    );

    // A multiday vacation is also submitted with minute-only input values.
    const vacation = {
      starts_at: `${day}T00:00-06:00`,
      ends_at: `${addDays(day, 2)}T23:59-06:00`,
      reason: "Vacaciones de prueba",
    };
    assert.equal((await command("block", vacation)).status, 200);
    assert.deepEqual(
      (await call(`availability?service=${service}&day=${addDays(day, 1)}`))
        .data,
      [],
    );
    const vacationId = (await call("admin", undefined, true)).data.blocks[0].id;
    assert.equal((await command("unblock", { id: vacationId })).status, 200);

    const booking = await command("book", {
      service_id: service,
      starts_at: `${day}T18:00:00-06:00`,
      name: "Prueba de bloqueo",
      phone: "88884455",
      consent: true,
    });
    assert.equal(booking.status, 200);
    const occupied = await command("block", rawBlock);
    assert.equal(occupied.status, 400);
    assert.match(occupied.data.error, /Hay citas/);
    assert.equal((await call("admin", undefined, true)).data.blocks.length, 0);
  } finally {
    globalThis.beautyDatabase = undefined;
    await db.pg.close();
  }
});
