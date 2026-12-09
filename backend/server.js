import express from "express";
import { pathToFileURL } from "node:url";
import { getPool } from "./config/db.js";
import { transactionsRouter } from "./routes/transactions.routes.js";
import { settlementsRouter } from "./routes/settlements.routes.js";
import { invoicesRouter } from "./routes/invoices.routes.js";
import { statementsRouter } from "./routes/statements.routes.js";
import { merchantsRouter } from "./routes/merchants.routes.js";
import { RequestError } from "./validation.js";

const database = {
  execute: (sql, params) => getPool().execute(sql, params),
  getConnection: () => getPool().getConnection()
};

export function createApp(db = database) {
  const app = express();

  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      message: "NETS Merchant Portal backend is running"
    });
  });

  app.use("/api/transactions", transactionsRouter(db));
  app.use("/api/settlements", settlementsRouter(db));
  app.use("/api/invoices", invoicesRouter(db));
  app.use("/api/statements", statementsRouter(db));
  app.use("/api/merchants", merchantsRouter(db));
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof RequestError) {
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    if (error.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large." });
    }
    if (error.type === "encoding.unsupported" || error.type === "charset.unsupported") {
      return res.status(415).json({ error: "Unsupported request body encoding." });
    }
    if (error instanceof URIError && error.status === 400) {
      return res.status(400).json({ error: "Invalid request URL." });
    }
    res.status(503).json({ error: "Database request failed. Check backend database readiness." });
  });

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 5000);
  if (process.env.NODE_ENV === "production" || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("Use a valid port and run this server in local development.");
    process.exitCode = 1;
  } else {
    createApp().listen(port, "127.0.0.1", () => {
      console.log(`Server running on http://127.0.0.1:${port}`);
    });
  }
}
