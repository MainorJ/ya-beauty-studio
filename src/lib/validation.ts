import { z } from "zod";
import { normalizePhone, withDateTimeSeconds } from "./format";
const uuid = z.string().uuid();
const id = z.object({ id: uuid });
const phone = z.string().transform(normalizePhone);
const text = z.string().trim();
const instant = z.string().datetime({ offset: true });
const blockInstant = z.preprocess(
  (value) => (typeof value === "string" ? withDateTimeSeconds(value) : value),
  z.string().datetime({
    offset: true,
    message: "Selecciona una fecha y hora válidas.",
  }),
);
const image = text.refine(
  (v) =>
    v === "" ||
    /^\/images\/[\w.-]+$/.test(v) ||
    /^\/api\/media\/[\w.-]+$/.test(v) ||
    /^https:\/\//.test(v),
  "Usa una imagen local o una URL HTTPS.",
);
export const phoneSchema = z.object({ phone });
export const commandSchemas = {
  book: z.object({
    service_id: uuid,
    starts_at: instant,
    name: text.min(2).max(100),
    phone,
    email: z.union([z.email(), z.literal("")]).optional(),
    consent: z.literal(true),
    expected_price: z.number().int().optional(),
    expected_duration: z.number().int().optional(),
    starts_at_list: z.array(instant).min(1).max(12).optional(),
    request_key: uuid.optional(),
    expected_sessions: z.number().int().min(1).max(12).optional(),
    coupon_code: text.max(30).optional(),
    expected_total: z.number().int().min(0).optional(),
    package_consent: z.boolean().optional(),
    expected_policy: text.max(5000).optional(),
    expected_interval: z.number().int().optional(),
    expected_free_hours: z.number().int().optional(),
    expected_late_fee: z.number().int().optional(),
  }),
  cancel: id.extend({ phone: phone.optional() }),
  apply_coupon: id.extend({
    phone: phone.optional(),
    coupon_code: text.min(3).max(30),
    expected_total: z.number().int().min(0),
  }),
  reschedule: id.extend({
    phone: phone.optional(),
    starts_at: instant,
    accept_late_fee: z.boolean().optional(),
  }),
  review: id.extend({
    phone: phone.optional(),
    rating: z.number().int().min(1).max(5),
    comment: text.max(1500),
    public_name: text.min(1).max(50),
  }),
  status: id.extend({ status: z.enum(["completed", "no_show"]) }),
  payment: id.extend({
    status: z.enum(["pending", "paid"]),
    method: text.max(80),
  }),
  charge_payment: id.extend({
    status: z.enum(["pending", "paid"]),
    method: text.max(80),
  }),
  coupon: z
    .object({
      id: z.union([uuid, z.literal("")]),
      code: text.toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/),
      discount_type: z.enum(["percent", "fixed"]),
      value: z.number().int().min(1).max(10000000),
      starts_at: blockInstant,
      ends_at: blockInstant,
      max_uses: z.number().int().min(1).nullable(),
      service_ids: z.array(uuid).min(1).max(200),
      active: z.boolean(),
    })
    .refine(
      (v) => new Date(v.ends_at) > new Date(v.starts_at),
      "El vencimiento debe ser posterior al inicio.",
    )
    .refine(
      (v) => v.discount_type !== "percent" || v.value <= 100,
      "El porcentaje debe ser de 1 a 100.",
    ),
  notes: id.extend({ notes: text.max(2000) }),
  service: z.object({
    id: z.union([uuid, z.literal("")]),
    category_id: uuid,
    name: text.min(2).max(150),
    description: text.max(2000),
    price: z.number().int().min(0).max(10000000),
    duration_minutes: z.number().int().min(5).max(720),
    buffer_minutes: z.number().int().min(0).max(720).optional(),
    image_url: image,
    active: z.boolean(),
    session_count: z.number().int().min(1).max(12).optional(),
    min_interval_days: z.number().int().min(1).max(365).optional(),
    package_horizon_days: z.number().int().min(1).max(365).optional(),
    reschedule_free_hours: z.number().int().min(0).max(720).optional(),
    late_reschedule_fee: z.number().int().min(0).max(10000000).optional(),
    session_policy: text.max(5000).optional(),
  }),
  category: z.object({
    id: z.union([uuid, z.literal("")]),
    name: text.min(2).max(80),
  }),
  block: z
    .object({
      starts_at: blockInstant,
      ends_at: blockInstant,
      reason: text.min(2).max(200),
    })
    .refine(
      (x) => new Date(x.ends_at) > new Date(x.starts_at),
      "La hora final debe ser posterior al inicio.",
    ),
  unblock: id,
  hours: z.object({
    weekday: z.number().int().min(0).max(6),
    opens: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    closes: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    active: z.boolean(),
  }),
  settings: z.object({
    name: text.min(2).max(100),
    description: text.max(2000),
    phone,
    address: text.min(5).max(300),
    instagram: z.union([
      z.url().refine((v) => v.startsWith("https://")),
      z.literal(""),
    ]),
    logo_url: image,
    hero_url: image,
    map_url: z.union([
      z.url().refine((v) => v.startsWith("https://")),
      z.literal(""),
    ]),
    min_notice_hours: z.number().int().min(0).max(168),
    horizon_days: z.number().int().min(1).max(365),
    slot_minutes: z.union([
      z.literal(5),
      z.literal(10),
      z.literal(15),
      z.literal(20),
      z.literal(30),
      z.literal(60),
    ]),
    cancellation_hours: z.number().int().min(0).max(168),
    policy: text.max(1500),
  }),
  portfolio: z.object({
    id: z.union([uuid, z.literal("")]),
    service_id: z.union([uuid, z.literal("")]),
    category_id: z.union([uuid, z.literal("")]),
    url: image.refine((v) => !!v, "Selecciona una imagen."),
    title: text.min(2).max(100),
    description: text.max(1500),
    featured: z.boolean(),
    active: z.boolean(),
    consent_confirmed: z.boolean(),
  }),
  delete_image: id,
  customer: id.extend({
    name: text.min(2).max(100),
    email: z.union([z.email(), z.literal("")]),
    notes: text.max(2000),
  }),
};
export type Command = keyof typeof commandSchemas;
