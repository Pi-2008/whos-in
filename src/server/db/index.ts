import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

const g = globalThis as unknown as { __db?: ReturnType<typeof create> };

function create() {
  const file = process.env.DATABASE_PATH ?? "./data/whosin.db";
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder: "./drizzle" }); // idempotent; keeps first run zero-setup
  return d;
}

export const db = (g.__db ??= create());
export { schema };
