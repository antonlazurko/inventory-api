import { expect, test } from "vitest";
import { expectConfirmedOnly, openStockedWarehouse, record } from "./testing.js";

const flour = { id: 1, sku: "FL-1", name: "Flour", unit: "kg", stock: 0 };

test("changes only the given fields of a Product", async () => {
  const { admin, staff } = await openStockedWarehouse();
  const others = (await staff.get("/products")).body.slice(0, 1);

  const renamed = await admin.patch("/products/1", { name: " Rye flour ", id: 9, stock: 9 });
  expect(renamed.status).toBe(200);
  expect(renamed.body).toEqual({ ...flour, name: "Rye flour" });
  const recoded = await admin.patch("/products/1", { sku: "rf-1" });
  expect(recoded.body).toEqual({ ...flour, name: "Rye flour", sku: "RF-1" });
  const all = await admin.patch("/products/1", { sku: "OIL", name: "Oil", unit: "l" });
  expect(all.body).toEqual({ id: 1, sku: "OIL", name: "Oil", unit: "l", stock: 0 });

  expect((await staff.get("/products")).body).toEqual([...others, all.body]);
});

test("changes the name and SKU after Movements exist and keeps the Stock", async () => {
  const { admin, staff } = await openStockedWarehouse();
  await record(staff, "receipt", 1.5);

  const response = await admin.patch("/products/1", { sku: "RF-1", name: "Rye flour" });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ ...flour, sku: "RF-1", name: "Rye flour", stock: 1.5 });
});

test("locks the Unit after the first Movement, even when nothing is left", async () => {
  const { admin, staff } = await openStockedWarehouse();
  await record(staff, "receipt", 1);
  await record(staff, "write-off", 1);

  const response = await admin.patch("/products/1", { unit: "pcs", name: "Rye", sku: "RF-1" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: {
      code: "UNIT_LOCKED",
      message: "The Unit cannot change because the Product has Movements",
    },
  });
  expect((await staff.get("/products")).body).toContainEqual(flour);

  const sameUnit = await admin.patch("/products/1", { unit: "kg", name: "Rye" });
  expect(sameUnit.status).toBe(200);
  expect(sameUnit.body).toEqual({ ...flour, name: "Rye" });
  // Movements of one Product do not lock the Unit of another.
  expect((await admin.patch("/products/2", { unit: "kg" })).status).toBe(200);
});

test("rejects the SKU of another Product but accepts the Product's own", async () => {
  const { admin, staff } = await openStockedWarehouse();

  const taken = await admin.patch("/products/1", { sku: "eg-1", name: "Rye", unit: "l" });
  expect(taken.status).toBe(409);
  expect(taken.body).toEqual({
    error: { code: "SKU_TAKEN", message: "Another Product has this SKU" },
  });
  expect((await staff.get("/products")).body).toContainEqual(flour);

  const own = await admin.patch("/products/1", { sku: "fl-1" });
  expect(own.status).toBe(200);
  expect(own.body).toEqual(flour);
});

test("rejects a change that is empty or breaks a rule", async () => {
  const { admin, staff } = await openStockedWarehouse();

  for (const [body, message] of [
    [undefined, "At least one of sku, name and unit is required"],
    [{}, "At least one of sku, name and unit is required"],
    [{ stock: 5 }, "At least one of sku, name and unit is required"],
    [
      { name: "Rye", sku: "a b" },
      "SKU must have 1 to 64 characters: Latin letters, digits, '.', '_', '-' or '/'",
    ],
    [{ sku: "RF-1", name: " " }, "Name must have 1 to 200 characters"],
    [{ name: null }, "Name must have 1 to 200 characters"],
    [{ name: "Rye", unit: "g" }, "Unit must be one of: pcs, kg, l, m"],
  ] as const) {
    const response = await admin.patch("/products/1", body);

    expect(response.status, JSON.stringify(body)).toBe(400);
    expect(response.body, JSON.stringify(body)).toEqual({
      error: { code: "VALIDATION_ERROR", message },
    });
  }
  expect((await staff.get("/products")).body).toContainEqual(flour);
});

test("answers 404 when changing an unknown Product", async () => {
  const { admin } = await openStockedWarehouse();

  for (const id of ["3", "0", "99999999999999999999", "FL-1", "%"]) {
    const response = await admin.patch(`/products/${id}`, { name: "Rye" });

    expect(response.status, id).toBe(404);
    expect(response.body.error.code, id).toBe("PRODUCT_NOT_FOUND");
  }
});

test("allows only Admins to change Products, before looking at the request", async () => {
  const { app, staff } = await openStockedWarehouse();

  for (const response of [
    await staff.patch("/products/1", { name: "Rye" }),
    await staff.patch("/products/1", {}),
    await staff.patch("/products/3", { name: "Rye" }),
  ]) {
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  }
  await expectConfirmedOnly(app, (caller) => caller.patch("/products/1", { name: "Rye" }));
  expect((await staff.get("/products")).body).toContainEqual(flour);
});
