import "server-only";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

// DATABASE_URL set → Neon (production / preview). Unset → embedded PGlite under .data/
// so the app runs locally with no Postgres install. Migrations are applied automatically
// for PGlite; for Neon run `npm run db:migrate`.
const globalForDb = globalThis as unknown as { __db?: Promise<DB> };

async function create(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    return drizzle(neon(url), { schema }) as unknown as DB;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  mkdirSync(dir, { recursive: true });
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as DB;
}

/**
 * For pages and server components: marks the render as request-time first, so
 * database reads never run during the build's prerender.
 */
export async function getRequestDb(): Promise<DB> {
  const { connection } = await import("next/server");
  await connection();
  return getDb();
}

export function getDb(): Promise<DB> {
  globalForDb.__db ??= create();
  return globalForDb.__db;
}

export { schema };
