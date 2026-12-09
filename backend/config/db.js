import mysql from "mysql2/promise";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true
});

export const DATABASE_NAME = "soi-2026-0504-jonas";
let pool;

export function getPool() {
  if (pool) return pool;

  const { DB_HOST, DB_PORT = "3306", DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_USER || !DB_PASSWORD || (DB_NAME && DB_NAME !== DATABASE_NAME)) {
    throw Object.assign(new Error("Invalid database configuration."), { code: "DB_CONFIG" });
  }
  const port = Number(DB_PORT);
  if (!/^\d+$/.test(DB_PORT) || port < 1 || port > 65535) {
    throw Object.assign(new Error("Invalid database port."), { code: "DB_CONFIG" });
  }

  pool = mysql.createPool({
    host: DB_HOST,
    port,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DATABASE_NAME,
    ssl: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
      verifyIdentity: true
    },
    dateStrings: true,
    decimalNumbers: false,
    waitForConnections: true,
    connectionLimit: 5
  });
  return pool;
}
