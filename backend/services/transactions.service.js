import { DEMO_MERCHANT_CODES } from "../validation.js";
import { merchantScope, settlementColumns } from "./settlements.service.js";

const transactionColumns = `
  t.transaction_id AS transactionId, t.merchant_id AS merchantId,
  linked.settlement_id AS settlementId, t.transaction_reference AS transactionReference,
  t.transaction_time AS transactionTime, t.payment_channel AS paymentChannel,
  t.amount AS amount, t.status AS status
`;

const settlementLink = `
  LEFT JOIN settlements AS linked
    ON linked.settlement_id = t.settlement_id AND linked.merchant_id = t.merchant_id
`;

export async function listTransactions(db, options) {
  const { merchantId, search, status, channel, startDate, endDate, page, pageSize } = options;
  const conditions = [merchantScope];
  const params = [merchantId, ...DEMO_MERCHANT_CODES];

  if (search) {
    conditions.push("t.transaction_reference LIKE ? ESCAPE '!'");
    params.push(`%${search.replace(/[!%_]/g, "!$&")}%`);
  }
  if (status) {
    conditions.push("t.status = ?");
    params.push(status);
  }
  if (channel) {
    conditions.push("t.payment_channel = ?");
    params.push(channel);
  }
  if (startDate) {
    conditions.push("t.transaction_time >= ?");
    params.push(`${startDate} 00:00:00`);
  }
  if (endDate) {
    conditions.push("t.transaction_time <= ?");
    params.push(`${endDate} 23:59:59`);
  }

  // Keep the total and page in one snapshot, including pages beyond the last result.
  const [rows] = await db.execute(`
    WITH filtered AS (
      SELECT ${transactionColumns}
      FROM transactions AS t
      JOIN merchants AS m ON m.merchant_id = t.merchant_id
      ${settlementLink}
      WHERE ${conditions.join(" AND ")}
    )
    SELECT listed.*, counts.total
    FROM (SELECT COUNT(*) AS total FROM filtered) AS counts
    LEFT JOIN (
      SELECT * FROM filtered
      ORDER BY transactionTime DESC, transactionId DESC
      LIMIT ? OFFSET ?
    ) AS listed ON TRUE
    ORDER BY listed.transactionTime DESC, listed.transactionId DESC
  `, [...params, pageSize, (page - 1) * pageSize]);

  const total = Number(rows[0].total);
  const transactions = rows.flatMap(({ total: count, ...transaction }) =>
    transaction.transactionId === null ? [] : [transaction]);
  return { transactions, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

export async function getTransaction(db, merchantId, transactionId) {
  const [rows] = await db.execute(`
    SELECT ${transactionColumns}
    FROM transactions AS t
    JOIN merchants AS m ON m.merchant_id = t.merchant_id
    ${settlementLink}
    WHERE ${merchantScope} AND t.transaction_id = ?
  `, [merchantId, ...DEMO_MERCHANT_CODES, transactionId]);

  const transaction = rows[0];
  if (!transaction) return null;

  let settlement = null;
  if (transaction.settlementId !== null) {
    const [settlements] = await db.execute(`
      SELECT ${settlementColumns}
      FROM settlements AS s
      WHERE s.merchant_id = ? AND s.settlement_id = ?
    `, [merchantId, transaction.settlementId]);
    settlement = settlements[0] ?? null;
  }
  return { ...transaction, settlement };
}
