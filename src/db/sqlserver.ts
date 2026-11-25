import sql from "mssql";
import config from "../config";

let pool: sql.ConnectionPool | null = null;
let connecting: Promise<sql.ConnectionPool> | null = null;

function sqlConfig(): sql.config {
  const { host, port, database, user, password, encrypt, trustServerCertificate } = config.sqlServer;
  const missing = [
    !host && "SQL_SERVER_HOST",
    !database && "SQL_SERVER_DATABASE",
    !user && "SQL_SERVER_USER",
    password === "" && "SQL_SERVER_PASSWORD",
  ].filter(Boolean);

  if (missing.length) {
    throw new Error(`SQL Server env is incomplete. Set ${missing.join(", ")} in \`.env\`.`);
  }

  const [server, instanceName] = host.split("\\");
  return {
    server,
    ...(instanceName ? {} : { port }),
    database,
    user,
    password,
    options: { encrypt, trustServerCertificate, ...(instanceName ? { instanceName } : {}) },
    connectionTimeout: 15000,
    requestTimeout: 15000,
  };
}

export async function ConnectSql(): Promise<sql.ConnectionPool> {
  if (pool?.connected) {
    return pool;
  }

  if (!connecting) {
    const candidate = new sql.ConnectionPool(sqlConfig());
    candidate.on("error", () => console.error("SQL Server pool error"));
    connecting = candidate.connect().then((connected) => {
      pool = connected;
      return connected;
    }).catch(async (error: unknown) => {
      await candidate.close().catch(() => undefined);
      throw error;
    }).finally(() => { connecting = null; });
  }
  return connecting;
}

export async function DisconnectSql(): Promise<void> {
  if (connecting) await connecting.catch(() => undefined);
  if (!pool) {
    return;
  }

  await pool.close();
  pool = null;
}
