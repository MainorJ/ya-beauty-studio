// Stop the local app before running. Updates application copy without resetting data.
import { initializeLocal } from "../src/lib/database";
import { readFile } from "node:fs/promises";
import path from "node:path";

if (process.env.NETLIFY || !process.argv.includes("--confirm-local-update"))
  throw new Error("Solo para actualizar la demo local: --confirm-local-update");

const db = await initializeLocal(path.join(process.cwd(), ".data/postgres"));
try {
  const sql = await readFile("supabase/migrations/001_schema.sql", "utf8");
  await db.pg.transaction(async (tx) => {
    for (const name of ["guard_schedule", "app_command"]) {
      const start = sql.indexOf(`create function ${name}(`);
      const end = sql.indexOf("\nend $$;", start) + 8;
      if (start < 0 || end < start) throw new Error("Definición no encontrada");
      await tx.exec(
        sql
          .slice(start, end)
          .replace("create function", "create or replace function"),
      );
    }
    await tx.exec(
      "alter table salon_settings alter column policy set default 'Puedes cancelar o reprogramar hasta una hora antes de tu cita.'",
    );
    await tx.query("update salon_settings set policy=$1 where policy=$2", [
      "Puedes cancelar o reprogramar hasta una hora antes de tu cita.",
      "Podés cancelar o reprogramar hasta una hora antes de tu cita.",
    ]);
  });
  console.log(
    "Textos actualizados. Citas, pagos, imágenes y código privado conservados.",
  );
} finally {
  await db.pg.close();
}
