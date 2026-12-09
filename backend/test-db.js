
import { DATABASE_NAME, getPool } from "./config/db.js";
import { DEMO_MERCHANT_CODES } from "./validation.js";

let pool;
try {
  pool = getPool();
  const [rows] = await pool.execute(`
    SELECT m.merchant_id AS merchantId,
      (SELECT COUNT(*) FROM transactions AS t WHERE t.merchant_id = m.merchant_id) AS transactions,
      (SELECT COUNT(*) FROM settlements AS s WHERE s.merchant_id = m.merchant_id) AS settlements,
      (SELECT COUNT(*) FROM invoices AS i WHERE i.merchant_id = m.merchant_id) AS invoices,
      (SELECT COUNT(*) FROM notifications AS n WHERE n.merchant_id = m.merchant_id) AS notifications
    FROM merchants AS m
    WHERE m.merchant_code IN (?, ?)
    ORDER BY m.merchant_id
  `, DEMO_MERCHANT_CODES);

  console.log(`MySQL read check succeeded for ${DATABASE_NAME}.`);
  console.table(rows);
  if (rows.length !== DEMO_MERCHANT_CODES.length) {
    console.log("One or more seeded demo merchants are missing.");
  }
} catch (error) {
  const code = /^[A-Z][A-Z0-9_]*$/.test(error.code) ? error.code : "UNKNOWN";
  console.error(`MySQL read check failed (${code}).`);
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
