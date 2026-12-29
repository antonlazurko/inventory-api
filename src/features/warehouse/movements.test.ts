import { afterEach, expect, test, vi } from "vitest";
import { type Client, expectConfirmedOnly, openWarehouse } from "./testing.js";

afterEach(() => {
  vi.useRealTimers();
});

/** A warehouse with flour in kg (id 1) and eggs in pcs (id 2), both without Movements. */
async function openStockedWarehouse() {
  const warehouse = await openWarehouse();
  await warehouse.admin.post("/products", { sku: "FL-1", name: "Flour", unit: "kg" });
  await warehouse.admin.post("/products", { sku: "EG-1", name: "Eggs", unit: "pcs" });
  return warehouse;
}

function record(caller: Client, type: string, quantity: unknown, productId = 1) {
  return caller.post(`/products/${productId}/movements`, { type, quantity });
}

async function stockOf(caller: Client, id: number): Promise<number> {
  const { body } = await caller.get("/products");
  return body.find((product: { id: number }) => product.id === id).stock;
}

test("records Movements of Staff and Admins and adds them up to Stock", async () => {
  const { admin, staff } = await openStockedWarehouse();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date() });
  const now = new Date().toISOString();

  const receipt = await staff.post("/products/1/movements", {
    type: "receipt",
    quantity: 12.5,
    comment: "  Monday delivery\n",
    recordedAt: "2020-01-01T00:00:00.000Z",
    recordedBy: { id: 1, username: "olena" },
    id: 50,
  });
  const writeOff = await record(admin, "write-off", 2.125);

  expect(receipt.status).toBe(201);
  expect(receipt.body).toEqual({
    id: 1,
    type: "receipt",
    quantity: 12.5,
    comment: "Monday delivery",
    recordedAt: now,
    recordedBy: { id: 2, username: "taras" },
  });
  expect(writeOff.status).toBe(201);
  expect(writeOff.body).toEqual({
    id: 2,
    type: "write-off",
    quantity: 2.125,
    comment: null,
    recordedAt: now,
    recordedBy: { id: 1, username: "olena" },
  });
  expect((await staff.get("/products")).body).toEqual([
    { id: 2, sku: "EG-1", name: "Eggs", unit: "pcs", stock: 0 },
    { id: 1, sku: "FL-1", name: "Flour", unit: "kg", stock: 10.375 },
  ]);
});

test("adds a Product with zero Stock", async () => {
  const { admin } = await openWarehouse();
  const response = await admin.post("/products", { sku: "A", name: "A", unit: "l" });
  expect(response.body).toEqual({ id: 1, sku: "A", name: "A", unit: "l", stock: 0 });
});

test("adds up decimal quantities exactly and writes off everything that is left", async () => {
  const { staff } = await openStockedWarehouse();
  await record(staff, "receipt", 0.1);
  await record(staff, "receipt", 0.2);
  expect(await stockOf(staff, 1)).toBe(0.3);

  expect((await record(staff, "write-off", 0.3)).status).toBe(201);

  expect(await stockOf(staff, 1)).toBe(0);
});

test("rejects a Write-off larger than the Stock and states what is available", async () => {
  const { staff } = await openStockedWarehouse();
  await record(staff, "receipt", 1.5);

  const response = await record(staff, "write-off", 1.501);

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: { code: "INSUFFICIENT_STOCK", message: "Only 1.5 kg is available" },
  });
  expect(await stockOf(staff, 1)).toBe(1.5);
  // The Stock of another Product does not count.
  expect((await record(staff, "write-off", 1, 2)).body.error.message).toBe(
    "Only 0 pcs is available",
  );
});

test("accepts only as many parallel Write-offs as the Stock allows", async () => {
  const { admin, staff } = await openStockedWarehouse();
  await record(staff, "receipt", 10);

  const responses = await Promise.all(
    [admin, staff, admin, staff, admin, staff].map((caller) => record(caller, "write-off", 3)),
  );

  const statuses = responses.map((response) => response.status).sort();
  expect(statuses).toEqual([201, 201, 201, 409, 409, 409]);
  expect(await stockOf(staff, 1)).toBe(1);
});

test("accepts quantities at the limits of the rules", async () => {
  const { staff } = await openStockedWarehouse();

  for (const [productId, quantity] of [
    [1, 0.001],
    [1, 1.005],
    [1, 999_999.999],
    [1, 1_000_000],
    [2, 1],
    [2, 1_000_000],
  ] as const) {
    const response = await record(staff, "receipt", quantity, productId);

    expect(response.status, String(quantity)).toBe(201);
    expect(response.body.quantity).toBe(quantity);
  }
  expect(await stockOf(staff, 1)).toBe(2_000_001.005);
});

test("rejects a Movement that breaks a rule and names the rule", async () => {
  const { staff } = await openStockedWarehouse();
  const quantityRule = "Quantity must be a number greater than 0 and at most 1000000";
  const precisionRule = "Quantity in kg must have at most 3 decimal places";
  const typeRule = "Type must be one of: receipt, write-off";
  const commentRule = "Comment must be text of at most 500 characters";

  for (const [productId, change, message] of [
    ...[undefined, null, "1", 0, -1, 1_000_000.001, 1e300].map(
      (quantity) => [1, { quantity }, quantityRule] as const,
    ),
    ...[0.0001, 0.0004, 1.0005, 999_999.9999].map(
      (quantity) => [1, { quantity }, precisionRule] as const,
    ),
    ...[0.5, 1.001].map(
      (quantity) => [2, { quantity }, "Quantity in pcs must be a whole number"] as const,
    ),
    ...[undefined, null, "Receipt", "sale"].map((type) => [1, { type }, typeRule] as const),
    ...[1, {}, "x".repeat(501)].map((comment) => [1, { comment }, commentRule] as const),
  ]) {
    const body = { type: "receipt", quantity: 1, ...change };
    const response = await staff.post(`/products/${productId}/movements`, body);

    expect(response.status, JSON.stringify(change)).toBe(400);
    expect(response.body, JSON.stringify(change)).toEqual({
      error: { code: "VALIDATION_ERROR", message },
    });
  }
  expect((await staff.post("/products/1/movements")).status).toBe(400);
  expect(await stockOf(staff, 1)).toBe(0);
  expect(await stockOf(staff, 2)).toBe(0);
});

test("trims a comment and returns an empty one as null", async () => {
  const { staff } = await openStockedWarehouse();

  for (const [comment, expected] of [
    [null, null],
    ["", null],
    [" \n ", null],
    [` ${"🥚".repeat(500)} `, "🥚".repeat(500)],
    ["two\nlines", "two\nlines"],
  ] as const) {
    const body = { type: "receipt", quantity: 1, comment };
    const response = await staff.post("/products/1/movements", body);

    expect(response.status).toBe(201);
    expect(response.body.comment).toBe(expected);
  }
});

test("answers 404 when recording a Movement of an unknown Product", async () => {
  const { staff } = await openStockedWarehouse();

  for (const id of ["3", "0", "-1", "1.0", "0x1", "99999999999999999999", "FL-1", "%20", "%"]) {
    const response = await staff.post(`/products/${id}/movements`, {
      type: "receipt",
      quantity: 1,
    });

    expect(response.status, id).toBe(404);
    expect(response.body, id).toEqual({
      error: { code: "PRODUCT_NOT_FOUND", message: "Product does not exist" },
    });
  }
});

test("turns outsiders away from recording Movements", async () => {
  const { app, staff } = await openStockedWarehouse();
  await expectConfirmedOnly(app, (caller) => record(caller, "receipt", 1));
  expect(await stockOf(staff, 1)).toBe(0);
});
