import { DEMO_MERCHANT_CODES } from "../validation.js";
import { merchantScope } from "./settlements.service.js";

const merchantSelect = `
  SELECT m.merchant_id AS merchantId, m.merchant_code AS merchantCode,
         m.merchant_name AS merchantName, m.business_type AS businessType
  FROM merchants AS m
`;

export async function listMerchants(db) {
  const [rows] = await db.execute(
    `${merchantSelect} WHERE m.merchant_code IN (?, ?) ORDER BY m.merchant_id`,
    DEMO_MERCHANT_CODES
  );
  return rows;
}

export async function getMerchant(db, merchantId) {
  const [rows] = await db.execute(
    `${merchantSelect} WHERE ${merchantScope}`,
    [merchantId, ...DEMO_MERCHANT_CODES]
  );
  return rows[0] ?? null;
}

export async function updateMerchant(db, merchantId, { merchantName, businessType }) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE merchants AS m SET merchant_name = ?, business_type = ? WHERE ${merchantScope}`,
      [merchantName, businessType, merchantId, ...DEMO_MERCHANT_CODES]
    );
    const merchant = await getMerchant(conn, merchantId);
    await conn.commit();
    return merchant;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
