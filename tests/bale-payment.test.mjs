import test from "node:test";
import assert from "node:assert/strict";

import {
  buildBaleInvoiceRequest,
  createBaleInvoicePayload,
  createBaleStartLink,
  getBalePaymentConfig,
  isBalePaymentConfigured,
  tomanToRial,
} from "../server/services/bale-payment.service.ts";

test("converts Toman to Rial using the Bale payment unit", () => {
  assert.equal(tomanToRial(125000), 1250000);
});

test("rejects invalid or unsafe payment amounts", () => {
  for (const amount of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => tomanToRial(amount), /INVALID_PAYMENT_AMOUNT/);
  }
});

test("builds a complete IRR wallet invoice with the selected provider token", () => {
  const invoice = buildBaleInvoiceRequest({
    chatId: 123456,
    orderNumber: "FRT-1001",
    amountRial: 2500000,
    payload: "opaque_payload",
    providerToken: "wallet-test-token",
  });

  assert.equal(invoice.chat_id, 123456);
  assert.equal(invoice.currency, "IRR");
  assert.equal(invoice.provider_token, "wallet-test-token");
  assert.equal(invoice.payload, "opaque_payload");
  assert.deepEqual(invoice.prices, [
    { label: "سفارش FRT-1001", amount: 2500000 },
  ]);
});

test("rejects invalid Bale invoice amounts", () => {
  assert.throws(
    () => buildBaleInvoiceRequest({
      chatId: 1,
      orderNumber: "FRT-1002",
      amountRial: 1.25,
      payload: "opaque_payload",
      providerToken: "wallet-test-token",
    }),
    /INVALID_PAYMENT_AMOUNT/,
  );
});

test("creates URL-safe, opaque invoice payloads", () => {
  const payload = createBaleInvoicePayload();
  assert.match(payload, /^[A-Za-z0-9_-]{32}$/);
});

test("builds the documented Bale bot start link", () => {
  assert.equal(
    createBaleStartLink("Fertinibot", "order_payload_123"),
    "https://ble.ir/Fertinibot?start=order_payload_123",
  );
  assert.equal(
    createBaleStartLink("Fertinibot", "has space"),
    "https://ble.ir/Fertinibot?start=has%20space",
  );
});

test("requires all server-side Bale credentials and a sufficiently long webhook secret", () => {
  const keys = [
    "BALE_BOT_TOKEN",
    "BALE_WALLET_PROVIDER_TOKEN",
    "BALE_BOT_USERNAME",
    "BALE_WEBHOOK_SECRET",
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  try {
    for (const key of keys) delete process.env[key];
    assert.equal(getBalePaymentConfig(), null);
    assert.equal(isBalePaymentConfigured(), false);

    process.env.BALE_BOT_TOKEN = "bot-token";
    process.env.BALE_WALLET_PROVIDER_TOKEN = "wallet-token";
    process.env.BALE_BOT_USERNAME = "@Fertinibot";
    process.env.BALE_WEBHOOK_SECRET = "short";
    assert.equal(getBalePaymentConfig(), null);

    process.env.BALE_WEBHOOK_SECRET = "a".repeat(64);
    assert.deepEqual(getBalePaymentConfig(), {
      botToken: "bot-token",
      walletProviderToken: "wallet-token",
      botUsername: "Fertinibot",
      webhookSecret: "a".repeat(64),
    });
    assert.equal(isBalePaymentConfigured(), true);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
