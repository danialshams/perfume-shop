import { randomBytes } from "node:crypto";

type BaleApiResponse<T> = {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
};

export type BalePaymentConfig = {
  botToken: string;
  walletProviderToken: string;
  botUsername: string;
  webhookSecret: string;
};

export function getBalePaymentConfig(): BalePaymentConfig | null {
  const botToken = process.env.BALE_BOT_TOKEN?.trim();
  const walletProviderToken = process.env.BALE_WALLET_PROVIDER_TOKEN?.trim();
  const botUsername = process.env.BALE_BOT_USERNAME?.trim().replace(/^@/, "");
  const webhookSecret = process.env.BALE_WEBHOOK_SECRET?.trim();

  if (
    !botToken ||
    !walletProviderToken ||
    !botUsername ||
    !webhookSecret ||
    webhookSecret.length < 32 ||
    !/^[A-Za-z0-9_]{5,32}$/.test(botUsername)
  ) {
    return null;
  }

  return { botToken, walletProviderToken, botUsername, webhookSecret };
}

export function isBalePaymentConfigured(): boolean {
  return getBalePaymentConfig() !== null;
}

export type ParsedBaleStartCommand = {
  isStartCommand: boolean;
  payload: string | null;
  payloadValid: boolean;
};

/** Parse Bale deep-link start commands without silently dropping bare /start. */
export function parseBaleStartCommand(value: unknown): ParsedBaleStartCommand {
  if (typeof value !== "string") {
    return { isStartCommand: false, payload: null, payloadValid: false };
  }
  const match = value.trim().match(/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?\s*$/i);
  if (!match) return { isStartCommand: false, payload: null, payloadValid: false };
  const payload = match[1] ?? null;
  return {
    isStartCommand: true,
    payload,
    payloadValid: payload === null || /^[A-Za-z0-9_-]{16,128}$/.test(payload),
  };
}
export function createBaleInvoicePayload(): string {
  return randomBytes(24).toString("base64url");
}

export function createBaleStartLink(botUsername: string, payload: string): string {
  return `https://ble.ir/${botUsername}?start=${encodeURIComponent(payload)}`;
}

export function tomanToRial(toman: number): number {
  if (!Number.isSafeInteger(toman) || toman <= 0) {
    throw new Error("INVALID_PAYMENT_AMOUNT");
  }

  const rial = toman * 10;
  if (!Number.isSafeInteger(rial)) {
    throw new Error("INVALID_PAYMENT_AMOUNT");
  }

  return rial;
}

export async function callBaleApi<T>(
  method: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const config = getBalePaymentConfig();
  if (!config) throw new Error("BALE_PAYMENT_NOT_CONFIGURED");

  const response = await fetch(
    `https://tapi.bale.ai/bot${config.botToken}/${method}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    },
  );

  const result = (await response.json().catch(() => null)) as
    | BaleApiResponse<T>
    | null;

  if (!response.ok || !result?.ok) {
    // Bale can echo the provider token in its error description. Redact both
    // configured credentials and provider-token-shaped values before logging.
    const safeDescription = (result?.description ?? "")
      .replaceAll(config.botToken, "[REDACTED]")
      .replaceAll(config.walletProviderToken, "[REDACTED]")
      .replace(/(provider_token\\s+)[^\\s,]+/gi, "$1[REDACTED]")
      .replace(/\\bWALLET-[A-Za-z0-9_-]+\\b/g, "[REDACTED_PROVIDER_TOKEN]");

    console.error("Bale API request failed", {
      method,
      status: response.status,
      errorCode: result?.error_code ?? null,
      description: safeDescription || null,
    });
    throw new Error("BALE_API_REQUEST_FAILED");
  }

  return result.result as T;
}

export function buildBaleInvoiceRequest(input: {
  chatId: number | string;
  orderNumber: string;
  amountRial: number;
  payload: string;
  providerToken: string;
}) {
  if (!Number.isSafeInteger(input.amountRial) || input.amountRial <= 0) {
    throw new Error("INVALID_PAYMENT_AMOUNT");
  }

  return {
    chat_id: input.chatId,
    title: "پرداخت سفارش فرتینی",
    description: `پرداخت سفارش ${input.orderNumber} در فروشگاه فرتینی`.slice(0, 255),
    payload: input.payload,
    provider_token: input.providerToken,
    currency: "IRR",
    prices: [
      {
        label: `سفارش ${input.orderNumber}`.slice(0, 64),
        amount: input.amountRial,
      },
    ],
  };
}

export async function sendBaleInvoice(input: {
  chatId: number | string;
  orderNumber: string;
  amountRial: number;
  payload: string;
}) {
  const config = getBalePaymentConfig();
  if (!config) throw new Error("BALE_PAYMENT_NOT_CONFIGURED");

  return callBaleApi(
    "sendInvoice",
    buildBaleInvoiceRequest({
      ...input,
      providerToken: config.walletProviderToken,
    }),
  );
}

export async function answerBalePreCheckout(input: {
  queryId: string;
  ok: boolean;
  errorMessage?: string;
}) {
  return callBaleApi("answerPreCheckoutQuery", {
    pre_checkout_query_id: input.queryId,
    ok: input.ok,
    ...(input.ok ? {} : { error_message: input.errorMessage || "پرداخت این سفارش امکان‌پذیر نیست." }),
  });
}

export async function sendBaleMessage(chatId: number | string, text: string) {
  return callBaleApi("sendMessage", {
    chat_id: chatId,
    text,
  });
}
