
import pool from "./config/db.js";

try {
  const [rows] = await pool.query(
    "SELECT DATABASE() AS database_name, COUNT(*) AS merchant_count FROM merchants"
  );

  console.log("MySQL connected successfully!");
  console.table(rows);
} catch (error) {
  console.error("Connection failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
