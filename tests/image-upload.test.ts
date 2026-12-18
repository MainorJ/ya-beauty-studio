import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareImageUpload } from "../src/lib/image-upload";
import {
  MAX_IMAGE_INPUT_BYTES,
  MAX_IMAGE_PREPARED_BYTES,
} from "../src/lib/image-settings";

test("Subida: fotos habituales llegan intactas al servidor para evitar doble compresión", async () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    const original = new File([new Uint8Array(1024)], "fotografia", { type });
    assert.equal(await prepareImageUpload(original), original);
  }
});

test("Subida: rechaza archivos vacíos o mayores de 8 MB antes de procesarlos", async () => {
  await assert.rejects(
    prepareImageUpload(new File([], "vacio.png")),
    /hasta 8 MB/,
  );
  await assert.rejects(
    prepareImageUpload(
      new File([new Uint8Array(MAX_IMAGE_INPUT_BYTES + 1)], "grande.png"),
    ),
    /hasta 8 MB/,
  );
});

test("Subida: un navegador sin preparación de fotos grandes ofrece un error claro", async () => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "createImageBitmap",
  );
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: undefined,
  });
  try {
    await assert.rejects(
      prepareImageUpload(
        new File([new Uint8Array(MAX_IMAGE_PREPARED_BYTES + 1)], "foto.png"),
      ),
      /hasta 4 MB/,
    );
  } finally {
    if (original)
      Object.defineProperty(globalThis, "createImageBitmap", original);
    else Reflect.deleteProperty(globalThis, "createImageBitmap");
  }
});
