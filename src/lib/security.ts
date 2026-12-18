import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
  createHmac,
} from "node:crypto";
import { promisify } from "node:util";
import type { NextRequest } from "next/server";
import { getDatabase, isDemo } from "./database";
const scrypt = promisify(scryptCallback);
export const SESSION_COOKIE = "ya_admin";
export async function hashPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  const h = (await scrypt(pin, salt, 64)) as Buffer;
  return `${salt}:${h.toString("hex")}`;
}
export async function verifyPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = (await scrypt(pin, salt, 64)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export const hashToken = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export async function enforceLimit(
  req: NextRequest,
  bucket: string,
  max = 60,
  seconds = 60,
) {
  const ip =
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";
  const key = createHmac("sha256", process.env.APP_SECRET || "local-demo-key")
    .update(`${ip}:${bucket}`)
    .digest("hex");
  if (
    !(await (
      await getDatabase()
    ).rpc<boolean>("app_limit", { p_key: key, p_max: max, p_seconds: seconds }))
  )
    throw new Error(
      "Demasiados intentos. Espera unos minutos y vuelve a probar.",
    );
}
export async function adminFromRequest(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await (
    await getDatabase()
  ).select<{ token_hash: string; admin_id: string; expires_at: string }>(
    "admin_session",
    { token_hash: hashToken(token) },
  );
  return rows[0] && new Date(rows[0].expires_at) > new Date()
    ? rows[0].admin_id
    : null;
}
export async function login(pin: string) {
  const db = await getDatabase();
  let admins = await db.select<{ id: string; pin_hash: string }>("admin_user");
  if (!admins.length) {
    const initial = isDemo() ? "48271635" : process.env.ADMIN_INITIAL_PIN;
    if (!initial || !/^\d{8,20}$/.test(initial))
      throw new Error(
        "El responsable debe configurar ADMIN_INITIAL_PIN de 8 a 20 dígitos.",
      );
    await db.insert(
      "admin_user",
      {
        salon_id: "11111111-1111-4111-8111-111111111111",
        pin_hash: await hashPin(initial),
      },
      "salon_id",
    );
    admins = await db.select("admin_user");
  }
  if (!(await verifyPin(pin, admins[0].pin_hash)))
    throw new Error("El código no es correcto.");
  const token = randomBytes(32).toString("hex");
  await db.insert("admin_session", {
    token_hash: hashToken(token),
    admin_id: admins[0].id,
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  return token;
}
export async function changePin(
  adminId: string,
  current: string,
  next: string,
) {
  const db = await getDatabase();
  const [admin] = await db.select<{ pin_hash: string }>("admin_user", {
    id: adminId,
  });
  if (!admin || !(await verifyPin(current, admin.pin_hash)))
    throw new Error("El código actual no es correcto.");
  await db.update(
    "admin_user",
    { pin_hash: await hashPin(next), updated_at: new Date().toISOString() },
    { id: adminId },
  );
  await db.remove("admin_session", { admin_id: adminId });
}
