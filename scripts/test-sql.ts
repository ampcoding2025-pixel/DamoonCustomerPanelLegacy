// Run: npx tsx scripts/test-sql.ts
import { ConnectSql, DisconnectSql } from "../src/db/sqlserver";

function quoteName(name: string): string {
  return `[${name.replace(/]/g, "]]")}]`;
}

async function main(): Promise<void> {
  const pool = await ConnectSql();
  const ping = await pool.request().query("SELECT DB_NAME() AS databaseName, @@SERVERNAME AS serverName");
  console.log(ping.recordset[0]);

  const tables = await pool.request().query(`
    SELECT TOP 20 TABLE_SCHEMA AS schemaName, TABLE_NAME AS tableName
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_TYPE = 'BASE TABLE'
    ORDER BY TABLE_SCHEMA, TABLE_NAME
  `);
  console.log(`tables: ${tables.recordset.length}`);
  console.table(tables.recordset);

  const first = tables.recordset[0] as { schemaName: string; tableName: string } | undefined;
  if (first) {
    const sample = await pool.request().query(
      `SELECT TOP 5 * FROM ${quoteName(first.schemaName)}.${quoteName(first.tableName)}`
    );
    console.log(`sample from ${first.schemaName}.${first.tableName}: ${sample.recordset.length} row(s)`);
    console.dir(sample.recordset, { depth: 2 });
  }
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => DisconnectSql());
