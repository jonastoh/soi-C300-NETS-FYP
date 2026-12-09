import { DEMO_MERCHANT_CODES, RequestError } from "../validation.js";
import { merchantScope } from "./settlements.service.js";

const headerColumns = `
  h.statement_id AS statementId, h.statement_reference AS statementReference,
  h.merchant_id AS merchantId, h.period_start AS periodStart, h.period_end AS periodEnd,
  h.issue_date AS issueDate
`;

async function readStatements(db, sql, params) {
  try {
    const [rows] = await db.execute(sql, params);
    return rows;
  } catch (error) {
    if (error.code === "ER_NO_SUCH_TABLE") {
      throw new RequestError(
        "Settlement statements require migration 001_settlement_statements.sql.",
        503, "STATEMENT_SETUP_REQUIRED"
      );
    }
    throw error;
  }
}

export async function listStatements(db, merchantId) {
  const rows = await readStatements(db, `
    SELECT ${headerColumns}, (
      SELECT COUNT(*) FROM settlement_statement_entries AS e WHERE e.statement_id = h.statement_id
    ) AS entryCount
    FROM settlement_statements AS h
    JOIN merchants AS m ON m.merchant_id = h.merchant_id
    WHERE ${merchantScope}
    ORDER BY h.period_end DESC, h.statement_id DESC
  `, [merchantId, ...DEMO_MERCHANT_CODES]);
  return rows.map((row) => ({ ...row, entryCount: Number(row.entryCount) }));
}

export async function getStatement(db, merchantId, statementId) {
  const rows = await readStatements(db, `
    SELECT ${headerColumns}, e.entry_id AS entryId, e.settlement_reference AS settlementReference,
           e.reported_gross_amount AS reportedGrossAmount, e.reported_fees_amount AS reportedFeesAmount,
           e.reported_net_amount AS reportedNetAmount, e.reported_settlement_date AS reportedSettlementDate,
           e.fixture_note AS fixtureNote
    FROM settlement_statements AS h
    JOIN merchants AS m ON m.merchant_id = h.merchant_id
    LEFT JOIN settlement_statement_entries AS e ON e.statement_id = h.statement_id
    WHERE ${merchantScope} AND h.statement_id = ?
    ORDER BY e.entry_id
  `, [merchantId, ...DEMO_MERCHANT_CODES, statementId]);
  if (!rows.length) return null;

  const { statementReference, periodStart, periodEnd, issueDate } = rows[0];
  const entries = rows.filter((row) => row.entryId !== null).map(({
    entryId, settlementReference, reportedGrossAmount, reportedFeesAmount, reportedNetAmount,
    reportedSettlementDate, fixtureNote
  }) => ({
    entryId, settlementReference, reportedGrossAmount, reportedFeesAmount, reportedNetAmount,
    reportedSettlementDate, fixtureNote
  }));
  return { statementId, statementReference, merchantId, periodStart, periodEnd, issueDate, entries };
}
