// Stop the local app first. Removes only the two exact QA identities used by this project's tests.
import { initializeLocal } from "../src/lib/database";
import path from "node:path";
if (process.env.NETLIFY || !process.argv.includes("--confirm-local-qa"))
  throw new Error(
    "Solo para limpiar los registros propios de QA: --confirm-local-qa",
  );
const db = await initializeLocal(path.join(process.cwd(), ".data/postgres"));
try {
  await db.pg.exec(`begin;
 create temporary table qa_ids as select a.id from appointment a join customer c on c.id=a.customer_id
 where (a.customer_name='Clienta de demostración' and c.phone='50688881111')
 or (a.customer_name='Prueba HTTP · demostración' and c.phone='50688882222');
 delete from survey_response where appointment_id in(select id from qa_ids);
 delete from appointment_status_history where appointment_id in(select id from qa_ids);
 delete from payment_history where payment_id in(select id from payment where appointment_id in(select id from qa_ids));
 delete from payment where appointment_id in(select id from qa_ids);
 delete from appointment where id in(select id from qa_ids);
 delete from customer where not exists(select 1 from appointment where customer_id=customer.id)
 and ((name='Clienta de demostración' and phone='50688881111') or (name='Prueba HTTP · demostración' and phone='50688882222'));
 drop table qa_ids; commit;`);
  // Reapply the final function definition in the existing local development database.
  const sql = await (
    await import("node:fs/promises")
  ).readFile("supabase/migrations/001_schema.sql", "utf8");
  const start = sql.indexOf("create function app_command");
  const end = sql.indexOf("\nend $$;", start) + 8;
  await db.pg.exec(
    sql
      .slice(start, end)
      .replace("create function", "create or replace function"),
  );
  const count = await db.pg.query<{ total: number }>(
    "select count(*)::int as total from appointment",
  );
  console.log(
    "Registros propios de QA retirados. Citas restantes conservadas:",
    count.rows[0].total,
  );
} finally {
  await db.pg.close();
}
