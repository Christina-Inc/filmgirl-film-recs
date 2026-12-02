// Applies drizzle/ migrations to the Neon database in DATABASE_URL.
// Local PGlite databases migrate themselves on first use.
import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set; nothing to migrate (local PGlite migrates automatically).");
  process.exit(1);
}

await migrate(drizzle(neon(url)), { migrationsFolder: "drizzle" });
console.log("Migrations applied.");
