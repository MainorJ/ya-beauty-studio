import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_INPUT_BYTES,
  MAX_IMAGE_PREPARED_BYTES,
} from "./image-settings";

export async function prepareImageUpload(file: File): Promise<File> {
  if (!file.size || file.size > MAX_IMAGE_INPUT_BYTES)
    throw new Error("Selecciona una fotografía de hasta 8 MB.");
  // Most files go straight to the server: avoid a first lossy conversion in
  // the browser before the final high-quality WebP encoding.
  if (file.size <= MAX_IMAGE_PREPARED_BYTES) return file;
  if (typeof createImageBitmap !== "function")
    throw new Error(
      "Selecciona una copia de hasta 4 MB para subirla desde este navegador.",
    );

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No pudimos preparar la fotografía.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.96),
    );
    if (!blob || blob.size > MAX_IMAGE_PREPARED_BYTES)
      throw new Error(
        "Selecciona una copia de hasta 4 MB para conservar su calidad al subirla.",
      );
    const extension =
      blob.type === "image/webp"
        ? "webp"
        : blob.type === "image/jpeg"
          ? "jpg"
          : "png";
    return new File([blob], `fotografia.${extension}`, { type: blob.type });
  } finally {
    bitmap.close();
  }
}
