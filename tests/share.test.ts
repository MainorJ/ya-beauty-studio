import { test } from "node:test";
import assert from "node:assert/strict";
import {
  copyStudioLink,
  nativeStudioShare,
  showFloatingShare,
  studioShareData,
  studioWhatsAppUrl,
} from "../src/lib/share";

test("Compartir: usa solo Inicio y elimina rutas, teléfonos y parámetros privados", () => {
  const data = studioShareData(
    "YA Beauty Studio",
    "https://ya-beauty-studio.netlify.app/mis-citas?phone=88887777&id=privado#historial",
  );
  assert.equal(data.url, "https://ya-beauty-studio.netlify.app/");
  assert.equal(data.title, "YA Beauty Studio");
  assert.ok(!JSON.stringify(data).includes("88887777"));
  assert.ok(!JSON.stringify(data).includes("privado"));
  const whatsapp = new URL(studioWhatsAppUrl(data));
  assert.equal(whatsapp.origin, "https://wa.me");
  assert.equal(whatsapp.searchParams.get("phone"), null);
  assert.equal(
    whatsapp.searchParams.get("text"),
    `${data.text}\n\n${data.url}`,
  );
  assert.match(whatsapp.searchParams.get("text")!, /Android:.*Chrome/);
  assert.match(whatsapp.searchParams.get("text")!, /iPhone:.*Safari/);
  assert.throws(() => studioShareData("Estudio", "javascript:alert(1)"));
});

test("Compartir: mantiene libres las pantallas de reserva, historial y administración", () => {
  for (const path of ["/", "/servicios", "/portafolio"])
    assert.equal(showFloatingShare(path), true);
  for (const path of [
    "/reservar",
    "/mis-citas",
    "/admin",
    "/admin/servicios",
    "/mas",
  ])
    assert.equal(showFloatingShare(path), false);
});

test("Compartir: llama al menú nativo con el enlace público y el nombre del salón", async () => {
  const data = studioShareData(
    "Mi estudio",
    "https://example.com/servicios?categoria=labios",
  );
  let received;
  const result = await nativeStudioShare(
    {
      async share(payload) {
        received = payload;
      },
    },
    data,
  );
  assert.equal(result, "shared");
  assert.deepEqual(received, data);
});

test("Compartir: cancelar el menú nativo no abre alternativas ni copia el enlace", async () => {
  const data = studioShareData("Estudio", "https://example.com");
  const result = await nativeStudioShare(
    {
      async share() {
        throw new DOMException("Cancelado", "AbortError");
      },
    },
    data,
  );
  assert.equal(result, "cancelled");
});

test("Compartir: navegador sin soporte o con acceso denegado ofrece alternativas", async () => {
  const data = studioShareData("Estudio", "https://example.com");
  assert.equal(await nativeStudioShare({}, data), "fallback");
  assert.equal(
    await nativeStudioShare(
      {
        async share() {
          throw new DOMException("Denegado", "NotAllowedError");
        },
      },
      data,
    ),
    "fallback",
  );
});

test("Compartir: confirma la copia solo si el portapapeles realmente la acepta", async () => {
  let copied;
  const url = "https://example.com/";
  assert.equal(
    await copyStudioLink(url, {
      async writeText(value) {
        copied = value;
      },
    }),
    true,
  );
  assert.equal(copied, url);
  assert.equal(await copyStudioLink(url), false);
  assert.equal(
    await copyStudioLink(url, {
      async writeText() {
        throw new Error("Permiso denegado");
      },
    }),
    false,
  );
});
