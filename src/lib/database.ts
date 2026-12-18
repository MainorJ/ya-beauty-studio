import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PGlite } from "@electric-sql/pglite";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";

export interface Database {
  rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T>;
  select<T = Record<string, unknown>>(
    table: string,
    filters?: Record<string, unknown>,
  ): Promise<T[]>;
  insert(
    table: string,
    data: Record<string, unknown>,
    conflict?: string,
  ): Promise<void>;
  update(
    table: string,
    data: Record<string, unknown>,
    filters: Record<string, unknown>,
  ): Promise<void>;
  remove(table: string, filters: Record<string, unknown>): Promise<void>;
}
const tables = new Set(["admin_user", "admin_session", "customer"]);
const assertTable = (t: string) => {
  if (!tables.has(t)) throw new Error("Tabla no permitida.");
};
export const isDemo = () =>
  process.env.APP_DEMO_MODE === "true" && !process.env.NETLIFY;
export class LocalDatabase implements Database {
  constructor(public pg: PGlite) {}
  async rpc<T>(name: string, args: Record<string, unknown> = {}) {
    if (
      !/^(app_(public|phone|admin|command|limit)|available_slots|coupon_quote|appointment_coupon_quote)$/.test(
        name,
      )
    )
      throw new Error("Operación no permitida.");
    const keys = Object.keys(args);
    const result = await this.pg.query<Record<string, T>>(
      `select ${name}(${keys.map((k, i) => `${k} := $${i + 1}`).join(",")}) as value`,
      Object.values(args),
    );
    return result.rows[0]?.value;
  }
  async select<T>(table: string, filters: Record<string, unknown> = {}) {
    assertTable(table);
    const keys = Object.keys(filters);
    const r = await this.pg.query<T>(
      `select * from ${table}${keys.length ? " where " + keys.map((k, i) => `${k}=$${i + 1}`).join(" and ") : ""}`,
      Object.values(filters),
    );
    return r.rows;
  }
  async insert(
    table: string,
    data: Record<string, unknown>,
    conflict?: string,
  ) {
    assertTable(table);
    const keys = Object.keys(data);
    await this.pg.query(
      `insert into ${table}(${keys.join(",")}) values(${keys.map((_, i) => `$${i + 1}`).join(",")})${conflict ? ` on conflict(${conflict}) do nothing` : ""}`,
      Object.values(data),
    );
  }
  async update(
    table: string,
    data: Record<string, unknown>,
    filters: Record<string, unknown>,
  ) {
    assertTable(table);
    const keys = Object.keys(data);
    const f = Object.keys(filters);
    await this.pg.query(
      `update ${table} set ${keys.map((k, i) => `${k}=$${i + 1}`).join(",")} where ${f.map((k, i) => `${k}=$${keys.length + i + 1}`).join(" and ")}`,
      [...Object.values(data), ...Object.values(filters)],
    );
  }
  async remove(table: string, filters: Record<string, unknown>) {
    assertTable(table);
    await this.pg.query(
      `delete from ${table} where ${Object.keys(filters)
        .map((k, i) => `${k}=$${i + 1}`)
        .join(" and ")}`,
      Object.values(filters),
    );
  }
}
class RemoteDatabase implements Database {
  constructor(private client: SupabaseClient) {}
  async rpc<T>(name: string, args: Record<string, unknown> = {}) {
    const { data, error } = await this.client.rpc(name, args);
    if (error) throw new Error(error.message);
    return data as T;
  }
  async select<T>(table: string, filters: Record<string, unknown> = {}) {
    assertTable(table);
    let q = this.client.from(table).select("*");
    for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data as T[];
  }
  async insert(
    table: string,
    data: Record<string, unknown>,
    conflict?: string,
  ) {
    assertTable(table);
    const { error } = await (conflict
      ? this.client
          .from(table)
          .upsert(data, { onConflict: conflict, ignoreDuplicates: true })
      : this.client.from(table).insert(data));
    if (error) throw new Error(error.message);
  }
  async update(
    table: string,
    data: Record<string, unknown>,
    filters: Record<string, unknown>,
  ) {
    assertTable(table);
    let q = this.client.from(table).update(data);
    for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
    const { error } = await q;
    if (error) throw new Error(error.message);
  }
  async remove(table: string, filters: Record<string, unknown>) {
    assertTable(table);
    let q = this.client.from(table).delete();
    for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
    const { error } = await q;
    if (error) throw new Error(error.message);
  }
}
declare global {
  var beautyDatabase: Promise<Database> | undefined;
}
export async function initializeLocal(dataDir?: string) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { btree_gist } =
    await import("@electric-sql/pglite/contrib/btree_gist");
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const pg = new PGlite({ dataDir, extensions: { btree_gist } });
  await pg.waitReady;
  const check = await pg.query<{ exists: boolean }>(
    "select exists(select 1 from information_schema.tables where table_schema='public' and table_name='salon')",
  );
  if (!check.rows[0].exists) {
    await pg.exec(
      await readFile(
        path.join(process.cwd(), "supabase/migrations/001_schema.sql"),
        "utf8",
      ),
    );
    await pg.exec(
      await readFile(path.join(process.cwd(), "supabase/seed.sql"), "utf8"),
    );
  }
  const bufferMigration = await pg.query<{ exists: boolean }>(
    "select exists(select 1 from information_schema.columns where table_schema='public' and table_name='appointment' and column_name='occupied_until')",
  );
  if (!bufferMigration.rows[0].exists) {
    await pg.exec(
      await readFile(
        path.join(process.cwd(), "supabase/migrations/003_service_buffer.sql"),
        "utf8",
      ),
    );
  }
  const packageMigration = await pg.query<{ exists: boolean }>(
    "select exists(select 1 from information_schema.tables where table_schema='public' and table_name='service_booking')",
  );
  if (!packageMigration.rows[0].exists) {
    await pg.exec(
      await readFile(
        path.join(
          process.cwd(),
          "supabase/migrations/004_packages_coupons.sql",
        ),
        "utf8",
      ),
    );
  }
  const lateCouponMigration = await pg.query<{ exists: boolean }>(
    "select to_regprocedure('public.appointment_coupon_quote(uuid,text,text,boolean)') is not null as exists",
  );
  if (!lateCouponMigration.rows[0].exists) {
    await pg.exec(
      await readFile(
        path.join(process.cwd(), "supabase/migrations/006_late_coupons.sql"),
        "utf8",
      ),
    );
  }
  return new LocalDatabase(pg);
}
export async function getDatabase(): Promise<Database> {
  if (!globalThis.beautyDatabase)
    globalThis.beautyDatabase = (async () => {
      if (isDemo())
        return initializeLocal(path.join(process.cwd(), ".data/postgres"));
      if (
        !process.env.SUPABASE_URL ||
        !process.env.SUPABASE_SERVICE_ROLE_KEY ||
        (process.env.APP_SECRET?.length ?? 0) < 32
      )
        throw new Error(
          "Falta configurar Supabase y APP_SECRET para activar la agenda.",
        );
      return new RemoteDatabase(
        createClient(
          process.env.SUPABASE_URL,
          process.env.SUPABASE_SERVICE_ROLE_KEY,
          { auth: { persistSession: false, autoRefreshToken: false } },
        ),
      );
    })().catch((e) => {
      globalThis.beautyDatabase = undefined;
      throw e;
    });
  return globalThis.beautyDatabase;
}
