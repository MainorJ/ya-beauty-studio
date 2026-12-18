import { test } from "node:test";
import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import {
  homeScreenDevice,
  homeScreenGuides,
  sharedHomeScreenHint,
} from "../src/lib/install";
import manifest from "../src/app/manifest";

test("Guía de inicio: reconoce iPhone, Android e iPad con identificación de Mac", () => {
  assert.equal(
    homeScreenDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"),
    "iphone",
  );
  assert.equal(
    homeScreenDevice("Mozilla/5.0 (Linux; Android 15; Pixel 9)"),
    "android",
  );
  assert.equal(
    homeScreenDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", 5),
    "iphone",
  );
  assert.equal(
    homeScreenDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", 0),
    "android",
  );
});

test("Guía de inicio: ofrece ambas opciones y pide la confirmación del teléfono", () => {
  assert.equal(homeScreenGuides.android.browser, "Chrome");
  assert.equal(homeScreenGuides.iphone.browser, "Safari");
  assert.match(
    homeScreenGuides.android.steps
      .map((step) => `${step.title} ${step.description}`)
      .join(" "),
    /Toca Instalar o Agregar/,
  );
  assert.match(
    homeScreenGuides.iphone.steps
      .map((step) => `${step.title} ${step.description}`)
      .join(" "),
    /Abrir como app web.*confirma/,
  );
  assert.match(sharedHomeScreenHint, /Android:/);
  assert.match(sharedHomeScreenHint, /iPhone:/);
  assert.match(sharedHomeScreenHint, /pantalla de inicio/);
});

test("PWA: el acceso inicia en la página pública y dispone de iconos reales", async () => {
  const data = manifest();
  assert.equal(data.start_url, "/");
  assert.equal(data.scope, "/");
  assert.equal(data.display, "standalone");
  assert.ok(data.icons?.some((icon) => icon.sizes === "192x192"));
  assert.ok(data.icons?.some((icon) => icon.sizes === "512x512"));
  for (const icon of data.icons ?? []) await access(`public${icon.src}`);
});
