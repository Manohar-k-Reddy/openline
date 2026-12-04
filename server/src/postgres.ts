import { createSyncFn } from "synckit";
import type { Database } from "./db.js";

// The gateway's stores use a synchronous statement interface. A dedicated driver
// thread owns one PostgreSQL session, including explicit recovery transactions.
export function postgresDatabase(): Database {
  const query = createSyncFn<(sql: string, values: unknown[]) => Promise<{
    rows: Record<string, unknown>[]; changes: number;
  }>>(new URL("./postgres-worker.js", import.meta.url));
  const identity = query("SELECT current_user AS role, to_regclass('openline.users') IS NOT NULL AS ready", []).rows[0];
  if (identity?.role !== "openline_gateway" || !identity.ready) throw new Error("OpenLine database role or schema is missing");
  return {
    prepare(sql) {
      let i = 0;
      const statement = sql.replace(/\?/g, () => `$${++i}`);
      return {
        get: (...values) => query(statement, values).rows[0],
        all: (...values) => query(statement, values).rows,
        run: (...values) => query(statement, values),
      };
    },
    exec(sql) { query(sql === "BEGIN IMMEDIATE" ? "BEGIN" : sql, []); },
    close() { query("CLOSE_CONNECTION", []); },
  };
}
