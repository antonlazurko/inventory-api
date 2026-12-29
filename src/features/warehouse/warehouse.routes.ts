import express, { Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { requireAdmin } from "../auth/index.js";
import { addProduct, listProducts } from "./products.js";
import { parseProduct } from "./validation.js";

/** Endpoints for Products and their Movements. Must be mounted after the confirmation check. */
export function warehouseRoutes(db: AppDatabase): Router {
  const router = Router();

  router.get("/products", (_req, res) => {
    res.json(listProducts(db));
  });

  router.post("/products", requireAdmin, express.json(), (req, res) => {
    res.status(201).json(addProduct(db, parseProduct(req.body)));
  });

  return router;
}
