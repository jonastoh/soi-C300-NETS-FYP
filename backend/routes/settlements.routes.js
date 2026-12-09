import { Router } from "express";
import { listSettlements } from "../services/settlements.service.js";
import { merchantQuery } from "../validation.js";

export function settlementsRouter(db) {
  const router = Router();

  router.get("/", async (req, res) => {
    const merchantId = merchantQuery(req.query);
    res.json({ settlements: await listSettlements(db, merchantId) });
  });

  return router;
}
