import { NextRequest, NextResponse } from "next/server";
import { adminFromRequest, enforceLimit } from "@/lib/security";
import { isDemo } from "@/lib/database";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { MAX_IMAGE_INPUT_BYTES, optimizeImage } from "@/lib/images";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  try {
    if (!(await adminFromRequest(req)))
      return NextResponse.json({ error: "Acceso privado." }, { status: 401 });
    const origin = req.headers.get("origin");
    if (
      req.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && new URL(origin).host !== req.headers.get("host"))
    )
      return NextResponse.json(
        { error: "Origen no permitido." },
        { status: 403 },
      );
    await enforceLimit(req, "upload", 20, 600);
    if (Number(req.headers.get("content-length")) > 9 * 1024 * 1024)
      throw new Error("La imagen debe pesar menos de 8 MB.");
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size > MAX_IMAGE_INPUT_BYTES)
      throw new Error("Selecciona una imagen de hasta 8 MB.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const optimized = await optimizeImage(bytes);
    const filename = `${randomUUID()}.webp`;
    if (isDemo()) {
      await mkdir(path.join(process.cwd(), ".data/uploads"), {
        recursive: true,
      });
      await writeFile(
        path.join(process.cwd(), ".data/uploads", filename),
        optimized.data,
      );
      return NextResponse.json({ url: `/api/media/${filename}` });
    }
    const client = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
    const { error } = await client.storage
      .from("portfolio")
      .upload(filename, optimized.data, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: false,
      });
    if (error) throw error;
    return NextResponse.json({
      url: client.storage.from("portfolio").getPublicUrl(filename).data
        .publicUrl,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "No se pudo subir la imagen." },
      { status: 400 },
    );
  }
}
