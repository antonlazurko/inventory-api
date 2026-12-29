import express, { type ErrorRequestHandler, Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { currentEmployee, requireAdmin } from "../auth/index.js";
import { readHistory, recordMovement } from "./movements.js";
import { addProduct, changeProduct, listProducts, productNotFound } from "./products.js";
import {
  parseHistoryPage,
  parseMovement,
  parsePositiveInteger,
  parseProduct,
  parseProductChange,
} from "./validation.js";

/** Endpoints for Products and their Movements. Must be mounted after the confirmation check. */
export function warehouseRoutes(db: AppDatabase): Router {
  const router = Router();

  router.get("/products", (_req, res) => {
    res.json(listProducts(db));
  });

  router.post("/products", requireAdmin, express.json(), (req, res) => {
    res.status(201).json(addProduct(db, parseProduct(req.body)));
  });

  router.patch("/products/:id", requireAdmin, express.json(), (req, res) => {
    const id = parseProductId(req.params.id);
    res.json(changeProduct(db, id, parseProductChange(req.body)));
  });

  router.get("/products/:id/movements", (req, res) => {
    const id = parseProductId(req.params.id);
    res.json(readHistory(db, id, parseHistoryPage(req.query)));
  });

  router.post("/products/:id/movements", express.json(), (req, res) => {
    const id = parseProductId(req.params.id);
    const fields = parseMovement(req.body);
    res.status(201).json(recordMovement(db, id, fields, currentEmployee(res)));
  });

  router.use("/products", rejectUndecodableId);

  return router;
}

/** Express cannot decode an id such as `%`, so it fails before the handler runs. */
const rejectUndecodableId: ErrorRequestHandler = (error, _req, _res, next) => {
  next(error instanceof URIError ? productNotFound() : error);
};

/** Only plain decimal ids can exist, so anything else is an unknown Product. */
function parseProductId(id: unknown): number {
  const parsed = parsePositiveInteger(id);
  if (parsed === undefined) {
    throw productNotFound();
  }
  return parsed;
}
