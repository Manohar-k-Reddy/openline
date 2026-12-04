import { Client } from "pg";
import { runAsWorker } from "synckit";

let client: Client | undefined;
runAsWorker(async (sql: string, values: unknown[]) => {
  try {
    if (sql === "CLOSE_CONNECTION") {
      await client?.end();
      client = undefined;
      return { rows: [], changes: 0 };
    }
    if (!client) {
      const url = new URL(process.env.OPENLINE_DATABASE_URL!);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (url.search || !["postgres:", "postgresql:"].includes(url.protocol)) throw new Error();
      const next = new Client({
        connectionString: url.href, connectionTimeoutMillis: 5000,
        ssl: local ? false : { rejectUnauthorized: true, ca: process.env.OPENLINE_DATABASE_CA },
      });
      next.on("error", () => process.exit(1));
      await next.connect();
      await next.query("SET search_path TO pg_catalog, openline");
      client = next;
    }
    const result = await client.query(sql, values);
    return { rows: result.rows, changes: result.rowCount ?? 0 };
  } catch {
    throw new Error("OpenLine database operation failed");
  }
});
