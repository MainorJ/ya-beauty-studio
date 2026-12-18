import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  MAX_IMAGE_INPUT_BYTES,
  MAX_IMAGE_OUTPUT_BYTES,
  optimizeImage,
} from "../src/lib/images";

test("Imágenes: JPG, PNG y WebP producen un WebP válido", async () => {
  for (const format of ["jpeg", "png", "webp"] as const) {
    const input = await sharp({
      create: { width: 300, height: 200, channels: 3, background: "#b76891" },
    })
      .toFormat(format)
      .toBuffer();
    const result = await optimizeImage(input);
    const metadata = await sharp(result.data).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.width, 300);
    assert.equal(metadata.height, 200);
    assert.ok(result.data.length <= MAX_IMAGE_OUTPUT_BYTES);
  }
});

test("Imágenes: conserva proporción, no recorta y no amplía fotos pequeñas", async () => {
  const input = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: "#ac5590" },
  })
    .png()
    .toBuffer();
  const large = await optimizeImage(input);
  assert.equal(large.width, 2000);
  assert.equal(large.height, 1000);
  const small = await optimizeImage(
    await sharp(input).resize(120, 60).png().toBuffer(),
  );
  assert.equal(small.width, 120);
  assert.equal(small.height, 60);
});

test("Imágenes: mantiene la transparencia de un logo PNG", async () => {
  const input = await sharp({
    create: {
      width: 40,
      height: 40,
      channels: 4,
      background: { r: 180, g: 60, b: 120, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
  const result = await optimizeImage(input);
  const { data, info } = await sharp(result.data)
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4);
  assert.equal(data[3], 0);
});

test("Imágenes: corrige orientación EXIF y retira los metadatos originales", async () => {
  const input = await sharp({
    create: { width: 120, height: 80, channels: 3, background: "#b76891" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const result = await optimizeImage(input);
  const metadata = await sharp(result.data).metadata();
  assert.equal(metadata.width, 80);
  assert.equal(metadata.height, 120);
  assert.equal(metadata.orientation, undefined);
  assert.equal(metadata.exif, undefined);
});

test("Imágenes: conserva resolución y admite más de 512 KB para fotos con mucho detalle", async () => {
  const pixels = Buffer.alloc(1200 * 1600 * 3);
  let state = 42;
  for (let index = 0; index < pixels.length; index++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    pixels[index] = state >>> 24;
  }
  const input = await sharp(pixels, {
    raw: { width: 1200, height: 1600, channels: 3 },
  })
    .png()
    .toBuffer();
  assert.ok(input.length < MAX_IMAGE_INPUT_BYTES);
  const result = await optimizeImage(input);
  assert.ok(result.data.length <= MAX_IMAGE_OUTPUT_BYTES);
  assert.ok(result.data.length > 512 * 1024);
  assert.ok(result.data.length < input.length);
  assert.equal(result.width, 1200);
  assert.equal(result.height, 1600);
});

test("Imágenes: rechaza contenido no admitido, vacío, corrupto y demasiado grande", async () => {
  await assert.rejects(optimizeImage(Buffer.alloc(0)), /hasta 8 MB/);
  await assert.rejects(
    optimizeImage(Buffer.alloc(MAX_IMAGE_INPUT_BYTES + 1)),
    /hasta 8 MB/,
  );
  await assert.rejects(
    optimizeImage(
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    ),
    /JPG, PNG o WebP/,
  );
  await assert.rejects(
    optimizeImage(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    /No pudimos leer/,
  );
  const complete = await sharp({
    create: { width: 100, height: 100, channels: 3, background: "#8e4e83" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    optimizeImage(complete.subarray(0, Math.floor(complete.length / 2))),
  );
});

test("Imágenes: rechaza animaciones sin convertirlas silenciosamente en una sola foto", async () => {
  const pixels = Buffer.alloc(16 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 16; x++) {
      const index = (y * 16 + x) * 4;
      pixels[index] = y < 16 ? 255 : 0;
      pixels[index + 2] = y < 16 ? 0 : 255;
      pixels[index + 3] = 255;
    }
  const animated = await sharp(pixels, {
    raw: { width: 16, height: 32, channels: 4, pageHeight: 16 },
  })
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer();
  assert.equal((await sharp(animated).metadata()).pages, 2);
  await assert.rejects(optimizeImage(animated), /sin animación/);
});
