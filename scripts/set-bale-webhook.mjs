const botToken = process.env.BALE_BOT_TOKEN?.trim();
const webhookSecret = process.env.BALE_WEBHOOK_SECRET?.trim();
const appUrl = process.env.APP_URL?.trim();

if (!botToken || !webhookSecret || webhookSecret.length < 32 || !appUrl) {
  throw new Error(
    "Set BALE_BOT_TOKEN, BALE_WEBHOOK_SECRET (at least 32 characters), and APP_URL before running this script.",
  );
}

const baseUrl = new URL(appUrl);
if (baseUrl.protocol !== "https:") {
  throw new Error("APP_URL must use HTTPS for the Bale webhook.");
}

const webhookUrl = new URL(
  `/api/v1/payment/bale/webhook/${encodeURIComponent(webhookSecret)}`,
  baseUrl,
);

const response = await fetch(
  `https://tapi.bale.ai/bot${botToken}/setWebhook`,
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: webhookUrl.toString() }),
    signal: AbortSignal.timeout(10000),
  },
);

const result = await response.json().catch(() => null);
if (!response.ok || !result?.ok || result.result !== true) {
  throw new Error(
    `Bale setWebhook failed (HTTP ${response.status}): ${result?.description || "unknown error"}`,
  );
}

console.log(`Bale webhook configured for ${baseUrl.origin}.`);
