import { randomInt } from "node:crypto";
import { hashPin } from "../src/lib/security";
const pin = String(randomInt(10_000_000, 100_000_000));
const hash = await hashPin(pin);
console.log("PIN temporal para entregar en privado a la anfitriona:", pin);
console.log(
  "Ejecutá este SQL en el proyecto correcto de Supabase. Revoca las sesiones administrativas:",
);
console.log(
  `begin; update public.admin_user set pin_hash='${hash}', updated_at=now(); delete from public.admin_session; commit;`,
);
