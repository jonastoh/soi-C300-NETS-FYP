import { Router } from "express";
import { getStatement, listStatements } from "../services/statements.service.js";
import { statementPdf } from "../services/merchant-documents.js";
import { merchantQuery, positiveInteger, RequestError } from "../validation.js";

export function statementsRouter(db) {
  const router = Router();

  async function statementFor(req) {
    const merchantId = merchantQuery(req.query);
    const statementId = positiveInteger(req.params.statementId, "statementId");
    const statement = await getStatement(db, merchantId, statementId);
    if (!statement) throw new RequestError("Settlement statement not found.", 404);
    return statement;
  }

  router.get("/", async (req, res) => {
    const merchantId = merchantQuery(req.query);
    res.json({ statements: await listStatements(db, merchantId) });
  });
  router.get("/:statementId", async (req, res) => {
    res.json({ statement: await statementFor(req) });
  });
  router.get("/:statementId/download", async (req, res) => {
    const statement = await statementFor(req);
    const pdf = await statementPdf(statement);
    res.set("Cache-Control", "no-store").attachment(`synthetic-statement-${statement.statementId}.pdf`).send(pdf);
  });

  return router;
}
