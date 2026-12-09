import { DEMO_MERCHANT_CODES } from "../validation.js";

export const merchantScope = "m.merchant_id = ? AND m.merchant_code IN (?, ?)";

export const settlementColumns = `
  s.settlement_id AS settlementId, s.merchant_id AS merchantId,
  s.settlement_reference AS settlementReference,
  s.gross_amount AS grossAmount, s.fees_amount AS feesAmount, s.net_amount AS netAmount,
  s.status AS status, s.expected_date AS expectedDate, s.settled_date AS settledDate
`;

export async function listSettlements(db, merchantId) {
  const [rows] = await db.execute(`
    SELECT ${settlementColumns}
    FROM settlements AS s
    JOIN merchants AS m ON m.merchant_id = s.merchant_id
    WHERE ${merchantScope}
    ORDER BY s.expected_date DESC, s.settlement_id DESC
  `, [merchantId, ...DEMO_MERCHANT_CODES]);
  return rows;
}
