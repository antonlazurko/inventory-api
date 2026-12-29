import { expect, test } from "vitest";
import {
  type Client,
  expectConfirmedOnly,
  openStockedWarehouse,
  record,
} from "./testing.js";

async function recordReceipts(caller: Client, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    expect((await record(caller, "receipt", 1)).status).toBe(201);
  }
}

async function readPage(caller: Client, query = "") {
  const response = await caller.get(`/products/1/movements${query}`);
  expect(response.status).toBe(200);
  return {
    ids: response.body.movements.map((movement: { id: number }) => movement.id),
    nextBefore: response.body.nextBefore,
  };
}

test("shows only the Product's own Movements as they were recorded, newest first", async () => {
  const { admin, staff } = await openStockedWarehouse();
  const receipt = await staff.post("/products/1/movements", {
    type: "receipt",
    quantity: 0.3,
    comment: "Monday delivery",
  });
  await record(staff, "receipt", 5, 2);
  const writeOff = await record(admin, "write-off", 0.1);
  expect((await record(staff, "write-off", 9)).status).toBe(409);

  const response = await staff.get("/products/1/movements");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ movements: [writeOff.body, receipt.body], nextBefore: null });
  expect(writeOff.body.recordedBy).toEqual({ id: 1, username: "olena" });
  expect(receipt.body.recordedBy).toEqual({ id: 2, username: "taras" });
});

test("reads the history in pages that new Movements do not shift", async () => {
  const { staff } = await openStockedWarehouse();
  await recordReceipts(staff, 4);

  expect(await readPage(staff, "?limit=2")).toEqual({ ids: [4, 3], nextBefore: 3 });
  await recordReceipts(staff, 1);
  // The last page is exactly full.
  expect(await readPage(staff, "?limit=2&before=3")).toEqual({ ids: [2, 1], nextBefore: null });
  expect(await readPage(staff, "?limit=3&before=3")).toEqual({ ids: [2, 1], nextBefore: null });
  expect(await readPage(staff, "?before=1")).toEqual({ ids: [], nextBefore: null });
  expect(await readPage(staff, "?limit=1")).toEqual({ ids: [5], nextBefore: 5 });
});

test("returns 50 Movements by default and up to 200 on request", async () => {
  const { staff } = await openStockedWarehouse();
  await recordReceipts(staff, 201);

  const byDefault = await readPage(staff);
  expect(byDefault.ids).toHaveLength(50);
  expect(byDefault.nextBefore).toBe(152);
  const largest = await readPage(staff, "?limit=200");
  expect(largest.ids).toHaveLength(200);
  expect(largest.nextBefore).toBe(2);
});

test("rejects an invalid limit or before", async () => {
  const { staff } = await openStockedWarehouse();
  const invalid = ["", "0", "-1", "1.5", "1e2", "ten", "%201"];

  for (const [query, message] of [
    ...[...invalid.map((value) => `limit=${value}`), "limit=201", "limit=1&limit=2"].map(
      (query) => [query, "limit must be a whole number from 1 to 200"] as const,
    ),
    ...[...invalid.map((value) => `before=${value}`), "before=1&before=2"].map(
      (query) => [query, "before must be a whole number greater than 0"] as const,
    ),
  ]) {
    const response = await staff.get(`/products/1/movements?${query}`);

    expect(response.status, query).toBe(400);
    expect(response.body, query).toEqual({ error: { code: "VALIDATION_ERROR", message } });
  }
});

test("tells a Product without Movements from an unknown one", async () => {
  const { staff } = await openStockedWarehouse();
  expect(await readPage(staff)).toEqual({ ids: [], nextBefore: null });

  for (const id of ["3", "0", "99999999999999999999", "FL-1", "%"]) {
    const response = await staff.get(`/products/${id}/movements`);

    expect(response.status, id).toBe(404);
    expect(response.body, id).toEqual({
      error: { code: "PRODUCT_NOT_FOUND", message: "Product does not exist" },
    });
  }
});

test("keeps the Movements of an Employee whose confirmation was withdrawn", async () => {
  const { admin, staff } = await openStockedWarehouse();
  const receipt = await record(staff, "receipt", 1);

  expect((await admin.delete("/employees/2/confirm")).status).toBe(204);

  expect((await staff.get("/products/1/movements")).status).toBe(403);
  const { body } = await admin.get("/products/1/movements");
  expect(body.movements).toEqual([receipt.body]);
  expect(body.movements[0].recordedBy.username).toBe("taras");
});

test("turns outsiders away from the history", async () => {
  const { app } = await openStockedWarehouse();
  await expectConfirmedOnly(app, (caller) => caller.get("/products/1/movements"));
});
