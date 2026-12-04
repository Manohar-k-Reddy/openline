// Run on a consistent SQLite backup with the recovered WAL next to it.
// Refuses a nonempty target. The operator connection is only used for the import.
import { DatabaseSync } from "node:sqlite";
import { Client } from "pg";
const tables = ["users","sessions","api_keys","devices","settings","calls","call_events","transcripts","messages","webhook_deliveries"];
let db, pg;
try {
  db = new DatabaseSync(process.argv[2], {readOnly:true});
  db.exec("BEGIN");
  if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
      db.prepare("PRAGMA user_version").get().user_version !== 3) throw new Error();
  const uri = new URL(process.env.OPENLINE_IMPORT_URL);
  if (uri.search) throw new Error();
  pg = new Client({connectionString:uri.href, ssl: ["localhost","127.0.0.1"].includes(uri.hostname) ? false :
    {rejectUnauthorized:true, ca:process.env.OPENLINE_DATABASE_CA}});
  await pg.connect();
  await pg.query("BEGIN");
  await pg.query("LOCK TABLE " + tables.map(t => "openline."+t).join(",") + " IN ACCESS EXCLUSIVE MODE NOWAIT");
  for (const t of tables) {
    if ((await pg.query("SELECT 1 FROM openline."+t+" LIMIT 1")).rowCount) throw new Error();
    const cols = db.prepare("PRAGMA table_info("+t+")").all().map(c=>c.name);
    const expected = (await pg.query("SELECT column_name FROM information_schema.columns WHERE table_schema='openline' AND table_name=$1",[t])).rows.map(c=>c.column_name);
    if (cols.length !== expected.length || !cols.every(c => expected.includes(c) && /^[a-z_]+$/.test(c))) throw new Error();
    const sql = "INSERT INTO openline."+t+" ("+cols.join(",")+") VALUES ("+cols.map((_,i)=>"$"+(i+1)).join(",")+")";
    let count=0;
    for (const row of db.prepare("SELECT * FROM "+t).iterate()) {
      await pg.query(sql,cols.map(c=>row[c])); count++;
    }
    if (Number((await pg.query("SELECT count(*) AS n FROM openline."+t)).rows[0].n)!==count) throw new Error();
  }
  for (const [t,col] of [["call_events","seq"],["webhook_deliveries","id"]]) {
    const next=(await pg.query("SELECT COALESCE(MAX("+col+"),0)+1 AS n FROM openline."+t)).rows[0].n;
    await pg.query("ALTER TABLE openline."+t+" ALTER COLUMN "+col+" RESTART WITH "+Number(next));
  }
  await pg.query("COMMIT");
  console.log("Verified import committed");
} catch {
  if(pg) await pg.query("ROLLBACK").catch(()=>{});
  console.error("Import failed. Check source integrity, version, target permissions and empty-target requirement.");
  process.exitCode=1;
} finally { db?.close(); await pg?.end(); }
