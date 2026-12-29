import { expect, test } from "vitest";
import { expectConfirmedOnly, openWarehouse } from "./testing.js";

const flour = { sku: "FL-1", name: "Flour", unit: "kg" };

test("adds a Product and lists it", async () => {
  const { admin, staff } = await openWarehouse();

  const empty = await staff.get("/products");
  expect(empty.status).toBe(200);
  expect(empty.body).toEqual([]);

  const response = await admin.post("/products", { ...flour, id: 7, stock: 5 });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({ id: 1, ...flour, stock: 0 });
  expect((await staff.get("/products")).body).toEqual([response.body]);
});

test("lists Products ordered by SKU, even with the same name", async () => {
  const { admin } = await openWarehouse();
  for (const sku of ["b-1", "C-1", "a-1"]) {
    expect((await admin.post("/products", { ...flour, sku })).status).toBe(201);
  }

  const { body } = await admin.get("/products");

  expect(body.map((product: { sku: string }) => product.sku)).toEqual(["A-1", "B-1", "C-1"]);
});

test("rejects an SKU that is taken in any letter case", async () => {
  const { admin } = await openWarehouse();
  await admin.post("/products", { ...flour, sku: "ab-1" });

  for (const sku of ["ab-1", "AB-1", "aB-1"]) {
    const response = await admin.post("/products", { ...flour, sku });

    expect(response.status, sku).toBe(409);
    expect(response.body, sku).toEqual({
      error: { code: "SKU_TAKEN", message: "Another Product has this SKU" },
    });
  }
  expect((await admin.get("/products")).body).toHaveLength(1);
});

test("accepts values at the limits of the rules", async () => {
  const { admin } = await openWarehouse();

  const longest = await admin.post("/products", {
    sku: "x".repeat(64),
    name: ` ${"🥖".repeat(200)}\n`,
    unit: "pcs",
  });
  expect(longest.status).toBe(201);
  expect(longest.body).toMatchObject({ sku: "X".repeat(64), name: "🥖".repeat(200) });

  const shortest = await admin.post("/products", { sku: "/", name: "a", unit: "l" });
  expect(shortest.status).toBe(201);
  const symbols = await admin.post("/products", { sku: "a.B_c-9/z", name: "a", unit: "m" });
  expect(symbols.body.sku).toBe("A.B_C-9/Z");
});

test("rejects a Product that breaks a rule and names the rule", async () => {
  const { admin } = await openWarehouse();
  const skuRule = "SKU must have 1 to 64 characters: Latin letters, digits, '.', '_', '-' or '/'";
  const nameRule = "Name must have 1 to 200 characters";
  const unitRule = "Unit must be one of: pcs, kg, l, m";

  for (const [change, message] of [
    ...[undefined, null, 1, "", "x".repeat(65), "a b", " a", "a\n", "ї", "ß"].map(
      (sku) => [{ sku }, skuRule] as const,
    ),
    ...[undefined, null, 1, "", " \n ", "x".repeat(201)].map(
      (name) => [{ name }, nameRule] as const,
    ),
    ...[undefined, null, 1, "", "KG", "g"].map((unit) => [{ unit }, unitRule] as const),
  ]) {
    const response = await admin.post("/products", { ...flour, ...change });

    expect(response.status, JSON.stringify(change)).toBe(400);
    expect(response.body, JSON.stringify(change)).toEqual({
      error: { code: "VALIDATION_ERROR", message },
    });
  }
  expect((await admin.post("/products")).status).toBe(400);
  expect((await admin.get("/products")).body).toEqual([]);
});

test("allows only Admins to add Products, before looking at the body", async () => {
  const { staff } = await openWarehouse();

  const malformed = staff.post("/products").type("json").send("{");
  for (const response of [
    await staff.post("/products", flour),
    await staff.post("/products", {}),
    await malformed,
  ]) {
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  }
  expect((await staff.get("/products")).body).toEqual([]);
});

test.each(["get", "post"] as const)("turns outsiders away from %s /products", async (method) => {
  const { app } = await openWarehouse();
  await expectConfirmedOnly(app, (caller) => caller[method]("/products"));
});
