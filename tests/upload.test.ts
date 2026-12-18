import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { NextRequest } from "next/server";
import { POST as upload } from "../src/app/api/upload/route";
import { POST as auth } from "../src/app/api/[...path]/route";
import { initializeLocal } from "../src/lib/database";
import { MAX_IMAGE_OUTPUT_BYTES } from "../src/lib/images";

test("Subida: Storage solo recibe WebP optimizado y requiere sesión válida", async () => {
  const db = await initializeLocal();
  const originalFetch = globalThis.fetch;
  const previous = Object.fromEntries(
    ["APP_DEMO_MODE", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].map(
      (key) => [key, process.env[key]],
    ),
  );
  const stored: { url: string; headers: Headers; bytes: Buffer }[] = [];
  globalThis.beautyDatabase = Promise.resolve(db);
  process.env.APP_DEMO_MODE = "true";
  async function request(
    bytes: Buffer,
    cookie = "",
    origin = "https://qa.local",
  ) {
    const form = new FormData();
    // A browser may send PNG content despite naming the result fotografia.webp.
    form.set(
      "file",
      new File([new Uint8Array(bytes)], "fotografia.webp", {
        type: "image/webp",
      }),
    );
    return upload(
      new NextRequest("https://qa.local/api/upload", {
        method: "POST",
        headers: { host: "qa.local", origin, cookie },
        body: form,
      }),
    );
  }
  try {
    const login = await auth(
      new NextRequest("https://qa.local/api/login", {
        method: "POST",
        headers: { host: "qa.local", "content-type": "application/json" },
        body: JSON.stringify({ pin: "48271635" }),
      }),
      { params: Promise.resolve({ path: ["login"] }) },
    );
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    process.env.APP_DEMO_MODE = "false";
    process.env.SUPABASE_URL = "https://storage-qa.invalid";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "clave-ficticia-solo-prueba-local";
    // No real Storage or network request is made by this test.
    globalThis.fetch = async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      assert.ok(
        url.startsWith(
          "https://storage-qa.invalid/storage/v1/object/portfolio/",
        ),
      );
      assert.equal(init?.method, "POST");
      stored.push({
        url,
        headers: new Headers(init?.headers),
        bytes: Buffer.from(init?.body as Uint8Array),
      });
      return new Response(
        JSON.stringify({
          Id: "archivo-de-prueba",
          Key: `portfolio/${url.split("/").at(-1)}`,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
    const png = await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: "#b76891" },
    })
      .png()
      .toBuffer();
    assert.equal((await request(png)).status, 401);
    assert.equal(
      (await request(png, cookie, "https://otro-sitio.invalid")).status,
      403,
    );
    assert.equal(
      (await request(Buffer.from("archivo falso"), cookie)).status,
      400,
    );
    assert.equal(stored.length, 0);
    for (const format of ["png", "jpeg", "webp"] as const) {
      const input = await sharp(png).toFormat(format).toBuffer();
      const response = await request(input, cookie);
      assert.equal(
        response.status,
        200,
        JSON.stringify(await response.clone().json()),
      );
      const body = await response.json();
      assert.match(
        body.url,
        /^https:\/\/storage-qa\.invalid\/storage\/v1\/object\/public\/portfolio\/[-a-f0-9]+\.webp$/,
      );
      const saved = stored.at(-1)!;
      assert.match(saved.url, /\.webp$/);
      assert.equal(saved.headers.get("content-type"), "image/webp");
      assert.equal(saved.headers.get("cache-control"), "max-age=31536000");
      assert.ok(saved.bytes.length <= MAX_IMAGE_OUTPUT_BYTES);
      const metadata = await sharp(saved.bytes).metadata();
      assert.equal(metadata.format, "webp");
      assert.equal(metadata.width, 2000);
      assert.equal(metadata.height, 1000);
    }
    assert.equal(stored.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.beautyDatabase = undefined;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await db.pg.close();
  }
});
