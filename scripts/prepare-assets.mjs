import sharp from "sharp";
import { mkdir, readFile, writeFile } from "node:fs/promises";
await mkdir("public/icons", { recursive: true });
for (const size of [192, 512])
  await sharp("public/images/logo.webp")
    .resize(size, size, { fit: "contain", background: "#ffffff" })
    .png()
    .toFile(`public/icons/icon-${size}.png`);
for (let n = 1; n <= 5; n++) {
  const input = `public/images/trabajo-${n}.webp`;
  const source = await readFile(input);
  const buffer = await sharp(source)
    .resize({ width: 1300, withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
  await writeFile(input, buffer);
}
