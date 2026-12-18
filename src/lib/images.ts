import sharp from "sharp";

import {
  MAX_IMAGE_INPUT_BYTES,
  MAX_IMAGE_OUTPUT_BYTES,
  MAX_IMAGE_DIMENSION,
  IMAGE_WEBP_QUALITY,
} from "./image-settings";
export {
  MAX_IMAGE_INPUT_BYTES,
  MAX_IMAGE_OUTPUT_BYTES,
  MAX_IMAGE_DIMENSION,
} from "./image-settings";
const MAX_IMAGE_PIXELS = 64_000_000;
const inputOptions = {
  limitInputPixels: MAX_IMAGE_PIXELS,
  failOn: "warning" as const,
};

function supportedSignature(bytes: Buffer) {
  return (
    (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP")
  );
}

/** Server-only image processing; originals are never stored by the upload route. */
export async function optimizeImage(bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_IMAGE_INPUT_BYTES)
    throw new Error("Selecciona una imagen de hasta 8 MB.");
  if (!supportedSignature(bytes))
    throw new Error("Usa una imagen JPG, PNG o WebP.");

  let metadata;
  try {
    metadata = await sharp(bytes, inputOptions).metadata();
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message))
      throw new Error(
        "La fotografía tiene demasiada resolución. Exporta una copia más pequeña e intenta de nuevo.",
      );
    throw new Error(
      "No pudimos leer la fotografía. Selecciona un archivo JPG, PNG o WebP válido.",
    );
  }
  if (
    !metadata.width ||
    !metadata.height ||
    !["jpeg", "png", "webp"].includes(metadata.format ?? "")
  )
    throw new Error("Usa una imagen JPG, PNG o WebP válida.");
  if ((metadata.pages ?? 1) > 1)
    throw new Error("Selecciona una fotografía sin animación.");

  // One high-quality encoding. No progressive quality/dimension reductions
  // just to hit a small target size.
  {
    let result;
    try {
      result = await sharp(bytes, inputOptions)
        .rotate()
        .resize({
          width: MAX_IMAGE_DIMENSION,
          height: MAX_IMAGE_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({
          quality: IMAGE_WEBP_QUALITY,
          alphaQuality: 100,
          smartSubsample: true,
          effort: 4,
        })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw new Error(
        "No pudimos optimizar la fotografía. Selecciona otro archivo JPG, PNG o WebP válido.",
      );
    }
    if (result.data.length <= MAX_IMAGE_OUTPUT_BYTES)
      return {
        data: result.data,
        width: result.info.width,
        height: result.info.height,
      };
  }
  throw new Error(
    "La fotografía optimizada sigue siendo demasiado grande. Exporta una copia más pequeña e intenta de nuevo.",
  );
}
