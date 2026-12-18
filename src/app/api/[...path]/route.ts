import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, isDemo } from "@/lib/database";
import {
  adminFromRequest,
  changePin,
  enforceLimit,
  hashToken,
  login,
  SESSION_COOKIE,
} from "@/lib/security";
import { commandSchemas, type Command, phoneSchema } from "@/lib/validation";
import { normalizePhone } from "@/lib/format";
import { currentWeekAvailability } from "@/lib/agenda";
import type { AdminData } from "@/lib/types";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
const response = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
function errorResponse(error: unknown) {
  const message =
    error instanceof z.ZodError
      ? "Revisa los datos: " +
        error.issues
          .map((x) => `${x.path.join(".")}: ${x.message}`)
          .slice(0, 3)
          .join(" · ")
      : error instanceof Error
        ? error.message
        : "No pudimos completar la operación.";
  const friendly = message.includes("appointment_no_overlap")
    ? "El horario acaba de ocuparse. Elige otro."
    : message.includes("coupon_code_key")
      ? "Ese código de cupón ya existe. Usa otro código."
      : message.includes("survey_response_appointment_id_key")
        ? "Esta cita ya tiene una reseña."
        : message.includes("service_category_salon_id_name_key")
          ? "Esa categoría ya existe."
          : message;
  return response(
    { error: friendly },
    friendly.includes("Demasiados")
      ? 429
      : friendly.includes("Acceso privado")
        ? 401
        : 400,
  );
}
export async function GET(req: NextRequest, ctx: Context) {
  try {
    const route = (await ctx.params).path.join("/");
    const db = await getDatabase();
    if (route === "public")
      return response({
        ...(await db.rpc<object>("app_public", { p_demo: isDemo() })),
        demo: isDemo(),
      });
    if (route === "admin") {
      if (!(await adminFromRequest(req)))
        return response({ error: "Acceso privado." }, 401);
      const adminData = await db.rpc<AdminData>("app_admin");
      const now = Date.now();
      return response({
        ...adminData,
        week_availability: currentWeekAvailability(adminData, now),
        availability_updated_at: new Date(now).toISOString(),
        demo: isDemo(),
      });
    }
    if (route === "availability") {
      await enforceLimit(req, "availability", 240);
      const q = req.nextUrl.searchParams;
      const service = z.string().uuid().parse(q.get("service"));
      const day = z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .parse(q.get("day"));
      const exclude = q.get("exclude");
      if (exclude) z.string().uuid().parse(exclude);
      const admin = !!(await adminFromRequest(req));
      // An exclusion may only be used by an admin or after matching the appointment's phone.
      if (exclude && !admin) {
        const phone = normalizePhone(q.get("phone") || "");
        const appointments = await db.rpc<{ id: string }[]>("app_phone", {
          p_phone: phone,
        });
        if (!appointments.some((a) => a.id === exclude))
          throw new Error("No encontramos esa cita para este teléfono.");
      }
      if (isDemo()) {
        const local = db as import("@/lib/database").LocalDatabase;
        const r = await local.pg.query<{ starts_at: Date }>(
          "select * from available_slots($1,$2,$3,$4)",
          [service, day, exclude, admin],
        );
        return response(r.rows);
      }
      return response(
        await db.rpc("available_slots", {
          p_service: service,
          p_day: day,
          p_exclude: exclude,
          p_admin: admin,
        }),
      );
    }
    return response({ error: "No encontrado." }, 404);
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(req: NextRequest, ctx: Context) {
  try {
    const origin = req.headers.get("origin");
    if (
      req.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && new URL(origin).host !== req.headers.get("host"))
    )
      return response({ error: "Origen no permitido." }, 403);
    if (!req.headers.get("content-type")?.includes("application/json"))
      return response({ error: "Formato no permitido." }, 415);
    const raw = await req.text();
    if (raw.length > 24000)
      return response({ error: "La solicitud es demasiado grande." }, 413);
    const body = JSON.parse(raw);
    const route = (await ctx.params).path.join("/");
    const db = await getDatabase();
    if (route === "login") {
      await enforceLimit(req, "admin-login", 5, 900);
      const { pin } = z
        .object({ pin: z.string().regex(/^\d{8,20}$/) })
        .parse(body);
      const token = await login(pin);
      const res = response({ ok: true });
      res.cookies.set(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: req.nextUrl.protocol === "https:",
        sameSite: "strict",
        path: "/",
        maxAge: 7 * 86400,
      });
      return res;
    }
    if (route === "logout") {
      const token = req.cookies.get(SESSION_COOKIE)?.value;
      if (token)
        await db.remove("admin_session", { token_hash: hashToken(token) });
      const res = response({ ok: true });
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    if (route === "change-pin") {
      const admin = await adminFromRequest(req);
      if (!admin) throw new Error("Acceso privado.");
      await enforceLimit(req, "change-pin", 5, 900);
      const v = z
        .object({
          current: z.string().regex(/^\d{8,20}$/),
          next: z.string().regex(/^\d{8,20}$/),
        })
        .parse(body);
      await changePin(admin, v.current, v.next);
      const res = response({ ok: true });
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    if (route === "phone") {
      await enforceLimit(req, "phone", 40, 600);
      const { phone } = phoneSchema.parse(body);
      return response(await db.rpc("app_phone", { p_phone: phone }));
    }
    if (route === "coupon") {
      await enforceLimit(req, "coupon", 25, 600);
      if (body.appointment_id !== undefined) {
        const v = z
          .object({
            appointment_id: z.string().uuid(),
            code: z.string().trim().min(3).max(30),
            phone: z.string().transform(normalizePhone).optional(),
          })
          .parse(body);
        const admin = !!(await adminFromRequest(req));
        if (!admin && !v.phone)
          throw new Error("Ingresa el teléfono de la reserva.");
        return response(
          await db.rpc("appointment_coupon_quote", {
            p_id: v.appointment_id,
            p_code: v.code,
            p_phone: v.phone || null,
            p_admin: admin,
          }),
        );
      }
      const v = z
        .object({
          service_id: z.string().uuid(),
          code: z.string().trim().max(30),
        })
        .parse(body);
      return response(
        await db.rpc("coupon_quote", {
          p_service: v.service_id,
          p_code: v.code,
        }),
      );
    }
    if (route === "command") {
      const action = z
        .enum(Object.keys(commandSchemas) as [Command, ...Command[]])
        .parse(body.action);
      const data = commandSchemas[action].parse(body.data);
      const admin = !!(await adminFromRequest(req));
      if (
        !admin &&
        !["book", "cancel", "reschedule", "review", "apply_coupon"].includes(
          action,
        )
      )
        throw new Error("Acceso privado.");
      if (!admin && action !== "book" && !("phone" in data && data.phone))
        throw new Error("Ingresa el teléfono de la reserva.");
      if (!admin) {
        await enforceLimit(req, "write", 40, 600);
        if ("phone" in data)
          await enforceLimit(req, `phone-write:${data.phone}`, 20, 600);
      }
      return response(
        await db.rpc("app_command", {
          p_action: action,
          p_data: data,
          p_admin: admin,
        }),
      );
    }
    return response({ error: "No encontrado." }, 404);
  } catch (e) {
    return errorResponse(e);
  }
}
