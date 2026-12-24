import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAdminOrderWhere, adminOrderPaymentJoin } from "../server/repositories/admin-order-query.ts";
import { compilePgQuery } from "../lib/db.ts";

test("checkout never persists a notification for an unpaid order", () => {
  const checkout = readFileSync(new URL("../server/services/checkout.service.ts", import.meta.url), "utf8");
  assert.doesNotMatch(checkout, /adminNotificationRepository\.create\s*\(/);
  assert.doesNotMatch(checkout, /type\s*:\s*["']order_created["']/);
});

test("admin orders only include successful and failed payment outcomes", () => {
  const { whereClause, values } = buildAdminOrderWhere({});
  assert.match(whereClause, /o\.payment_status IN \('PAID', 'FAILED'\)/);
  assert.deepEqual(values, []);
});

test("searches all line items and filters by payment/shipping before pagination", () => {
  const { whereClause, values } = buildAdminOrderWhere({search:"Amber_200%", payment_status:"PAID", shipping_status:"SHIPPED"});
  assert.match(whereClause, /EXISTS \(SELECT 1 FROM order_items matching_item WHERE matching_item\.order_id = o\.id/);
  assert.match(whereClause, /o\.status IN \('SHIPPED', 'DELIVERED'\)/);
  assert.match(whereClause, /o\.payment_status = \?/);
  assert.equal(values[0], "%Amber!_200!%%");
  assert.equal(values.at(-1), "PAID");
  const count = compilePgQuery(`SELECT COUNT(*) FROM orders o ${whereClause}`, values);
  const page = compilePgQuery(`SELECT o.id FROM orders o ${whereClause} LIMIT ? OFFSET ?`, [...values, 10, 10]);
  assert.deepEqual(count.params, page.params.slice(0, -2));
  assert.equal(page.params.length, 10);
});

test("supports Persian digits and formatted international phones", () => {
  const { whereClause, values } = buildAdminOrderWhere({search:"+۹۸ (۹۱۲) ۱۲۳-۴۵۶۷"});
  assert.match(whereClause, /regexp_replace/);
  assert.equal(values[0], "%+98 (912) 123-4567%");
  assert.deepEqual(values.slice(-2), ["%9121234567%", "%9121234567%"]);
});

test("not-shipped excludes delivery and the order list selects exactly one representative payment", () => {
  const { whereClause } = buildAdminOrderWhere({shipping_status:"NOT_SHIPPED"});
  assert.match(whereClause, /NOT IN \('SHIPPED', 'DELIVERED'\)/);
  assert.match(adminOrderPaymentJoin, /LEFT JOIN LATERAL/);
  assert.match(adminOrderPaymentJoin, /attempt\.status = 'SUCCESS'/);
  assert.match(adminOrderPaymentJoin, /attempt\.id DESC\s+LIMIT 1/);
});
