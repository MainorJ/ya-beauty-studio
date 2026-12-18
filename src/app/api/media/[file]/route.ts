import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { isDemo } from "@/lib/database";
export async function GET(
  _: Request,
  ctx: { params: Promise<{ file: string }> },
) {
  const { file } = await ctx.params;
  if (!isDemo() || !/^[-a-f0-9]+\.(jpg|png|webp)$/.test(file))
    return new Response("No encontrado", { status: 404 });
  try {
    const data = await readFile(
      path.join(process.cwd(), ".data/uploads", file),
    );
    return new NextResponse(data, {
      headers: {
        "Content-Type": `image/${file.endsWith(".jpg") ? "jpeg" : file.split(".").pop()}`,
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
