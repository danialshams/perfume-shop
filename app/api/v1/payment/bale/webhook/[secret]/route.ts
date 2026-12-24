import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { db } from "@/lib/db";
import { adminNotificationRepository } from "@/server/repositories/admin-notification.repository";
import { paymentRepository } from "@/server/repositories/payment.repository";
import {
  answerBalePreCheckout,
  getBalePaymentConfig,
  parseBaleStartCommand,
  sendBaleInvoice,
  sendBaleMessage,
  tomanToRial,
} from "@/server/services/bale-payment.service";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ secret: string }>;
};

type BaleSuccessfulPayment = {
  currency?: string;
  total_amount?: number;
  invoice_payload?: string;
  telegram_payment_charge_id?: string;
  provider_payment_charge_id?: string;
};

type BaleMessage = {
  chat?: { id?: number | string; type?: string };
  from?: { id?: number | string };
  text?: string;
  successful_payment?: BaleSuccessfulPayment;
};

type BalePreCheckoutQuery = {
  id?: string;
  from?: { id?: number | string };
  currency?: string;
  total_amount?: number;
  invoice_payload?: string;
};

type BaleUpdate = {
  update_id?: number;
  message?: BaleMessage;
  pre_checkout_query?: BalePreCheckoutQuery;
};

type OrderRow = RowDataPacket & {
  id: number;
  cart_id: string | null;
  order_number: string;
  customer_name: string | null;
  total_amount: number | string;
  payment_status: string;
  payment_intent_id: string | null;
  status: string;
  created_at: string | Date;
  is_expired: boolean | number;
};

function parsePaymentMetadata(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : {};
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function isInvoiceSending(metadata: Record<string, unknown>): boolean {
  if (!metadata.invoice_sending) return false;
  const startedAt = metadata.invoice_sending_at;
  if (typeof startedAt !== "string") return false;
  const timestamp = Date.parse(startedAt);
  return Number.isFinite(timestamp) && timestamp > Date.now() - 2 * 60 * 1000;
}

function matchesSecret(received: string, expected: string): boolean {
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return (
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

async function findPaymentAndOrder(payload: string) {
  const payment = await paymentRepository.findByAuthority(payload);
  if (!payment || payment.provider !== "bale_wallet") return null;

  const [orders] = await db.execute<OrderRow[]>(
    `
    SELECT id, cart_id, order_number, customer_name, total_amount, payment_status, payment_intent_id, status, created_at,
           (created_at < NOW() - INTERVAL '60 minutes') AS is_expired
    FROM orders
    WHERE id = ?
    LIMIT 1
    `,
    [payment.order_id],
  );

  const order = orders[0];
  if (!order) return null;

  return { payment, order };
}

async function handleStartMessage(message: BaleMessage) {
  const chatId = message.chat?.id;
  if (!chatId) return;

  const chatType = message.chat?.type?.toLowerCase();
  if (chatType && chatType !== "private") return;

  const parsedStart = parseBaleStartCommand(message.text);
  if (!parsedStart.isStartCommand) return;

  if (!parsedStart.payload) {
    await sendBaleMessage(
      chatId,
      "برای دریافت فاکتور، از صفحه تسویه‌حساب فرتینی روی «پرداخت با کیف پول بله» بزنید و از لینک اختصاصی همان سفارش وارد این گفتگو شوید. دستور /start بدون کد پرداخت، فاکتور سفارش ایجاد نمی‌کند.",
    );
    return;
  }

  if (!parsedStart.payloadValid) {
    await sendBaleMessage(
      chatId,
      "کد لینک پرداخت معتبر نیست. لطفاً از صفحه تسویه‌حساب فرتینی یک لینک پرداخت تازه دریافت کنید.",
    );
    return;
  }

  const payload = parsedStart.payload;
  const record = await findPaymentAndOrder(payload);

  if (
    !record ||
    record.payment.status !== "PENDING" ||
    record.order.payment_status !== "UNPAID" ||
    record.order.status !== "PENDING_PAYMENT" ||
    Boolean(record.order.is_expired)
  ) {
    await sendBaleMessage(
      chatId,
      "لینک پرداخت معتبر نیست یا این سفارش قبلاً پرداخت شده است. برای دریافت لینک تازه، از فروشگاه فرتینی اقدام کنید.",
    );
    return;
  }

  const payerId = message.from?.id ?? chatId;

  const metadata = parsePaymentMetadata(record.payment.payload);
  if (metadata.bale_payer_id && String(metadata.bale_payer_id) !== String(payerId)) {
    await sendBaleMessage(chatId, "این لینک پرداخت قبلاً به حساب دیگری متصل شده است.");
    return;
  }
  if (metadata.invoice_sent_at || isInvoiceSending(metadata)) {
    await sendBaleMessage(chatId, "فاکتور این سفارش قبلاً برای شما ارسال شده است. همان فاکتور را در همین گفت‌وگو باز کنید.");
    return;
  }

  const amountRial = tomanToRial(Number(record.order.total_amount));
  if (Number(record.payment.amount) !== Number(record.order.total_amount)) {
    throw new Error("BALE_ORDER_AMOUNT_MISMATCH");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [lockedPayments] = await connection.execute<RowDataPacket[]>(
      "SELECT id, status, provider, payload FROM payments WHERE id = ? FOR UPDATE",
      [record.payment.id],
    );
    const lockedPayment = lockedPayments[0];
    const lockedMetadata = parsePaymentMetadata(lockedPayment?.payload);
    if (!lockedPayment || lockedPayment.status !== "PENDING" || lockedPayment.provider !== "bale_wallet") {
      throw new Error("BALE_PAYMENT_NOT_PENDING");
    }
    if (lockedMetadata.bale_payer_id && String(lockedMetadata.bale_payer_id) !== String(payerId)) {
      await connection.rollback();
      await sendBaleMessage(chatId, "این لینک پرداخت قبلاً به حساب دیگری متصل شده است.");
      return;
    }
    if (lockedMetadata.invoice_sent_at || isInvoiceSending(lockedMetadata)) {
      await connection.rollback();
      await sendBaleMessage(chatId, "فاکتور این سفارش قبلاً برای شما ارسال شده است. همان فاکتور را در همین گفت‌وگو باز کنید.");
      return;
    }
    await connection.execute(
      "UPDATE payments SET payload = ?, updated_at = NOW() WHERE id = ?",
      [JSON.stringify({ ...lockedMetadata, bale_payer_id: String(payerId), invoice_sending: true, invoice_sending_at: new Date().toISOString() }), record.payment.id],
    );
    await connection.commit();
  } catch (error) {
    try { await connection.rollback(); } catch {}
    throw error;
  } finally {
    connection.release();
  }

  let invoiceCreated = false;
  try {
    const invoiceMessage = await sendBaleInvoice({
      chatId: chatId,
      orderNumber: record.order.order_number,
      amountRial,
      payload,
    });
    invoiceCreated = true;
    const invoiceMetadata = {
      ...metadata,
      bale_payer_id: String(payerId),
      invoice_sending: false,
      invoice_sending_at: null,
      invoice_sent_at: new Date().toISOString(),
      invoice_message_id: (invoiceMessage as { message_id?: number } | undefined)?.message_id ?? null,
    };
    await db.execute(
      "UPDATE payments SET payload = ?, updated_at = NOW() WHERE id = ?",
      [JSON.stringify(invoiceMetadata), record.payment.id],
    );
  } catch (error) {
    try {
      await db.execute(
        "UPDATE payments SET payload = ?, updated_at = NOW() WHERE id = ?",
        [JSON.stringify({ ...metadata, bale_payer_id: String(payerId), invoice_sending: false, invoice_sending_at: null }), record.payment.id],
      );
    } catch {
      console.error("Bale invoice state reset failed", {
        paymentId: record.payment.id,
      });
    }

    if (!invoiceCreated) {
      try {
        await sendBaleMessage(
          chatId,
          "در حال حاضر صدور فاکتور پرداخت انجام نشد و هیچ پرداختی ثبت نشده است. لطفاً از صفحه تسویه‌حساب فرتینی دوباره اقدام کنید یا با پشتیبانی فروشگاه تماس بگیرید.",
        );
      } catch {
        console.error("Bale invoice failure notice could not be sent", {
          paymentId: record.payment.id,
        });
      }
    }
    throw error;
  }
}

async function handlePreCheckout(query: BalePreCheckoutQuery) {
  if (!query.id) return;

  const payload = query.invoice_payload || "";
  const record = payload ? await findPaymentAndOrder(payload) : null;
  const expectedAmount = record
    ? tomanToRial(Number(record.order.total_amount))
    : null;

  const metadata = record ? parsePaymentMetadata(record.payment.payload) : {};
  const checks = {
    recordFound: Boolean(record),
    senderPresent: Boolean(query.from?.id),
    payerMatches: Boolean(
      record &&
        query.from?.id &&
        metadata.bale_payer_id &&
        String(metadata.bale_payer_id) === String(query.from.id),
    ),
    paymentPending: record?.payment.status === "PENDING",
    orderUnpaid: record?.order.payment_status === "UNPAID",
    orderPending: record?.order.status === "PENDING_PAYMENT",
    orderNotExpired: Boolean(record && !Boolean(record.order.is_expired)),
    paymentIntentMatches: Boolean(
      record && record.payment.payment_intent_id === record.order.payment_intent_id,
    ),
    currencyIsIRR: query.currency === "IRR",
    amountIsInteger: Number.isSafeInteger(query.total_amount),
    amountMatches: Number.isSafeInteger(query.total_amount) && query.total_amount === expectedAmount,
    storedAmountsMatch: Boolean(
      record && Number(record.payment.amount) === Number(record.order.total_amount),
    ),
  };
  const valid = Object.values(checks).every(Boolean);

  let finalValid = valid;
  let pendingPaymentUpdated: boolean | null = null;
  if (finalValid && record) {
    const nextMetadata = {
      ...metadata,
      last_pre_checkout_at: new Date().toISOString(),
    };
    const [updated] = await db.execute<ResultSetHeader>(
      "UPDATE payments SET payload = ?, updated_at = NOW() WHERE id = ? AND status = 'PENDING'",
      [JSON.stringify(nextMetadata), record.payment.id],
    );
    pendingPaymentUpdated = Boolean(updated.affectedRows);
    if (!pendingPaymentUpdated) finalValid = false;
  }

  // Log only validation flags and amounts; never log payer IDs or invoice payloads.
  console.info("Bale pre-checkout validation", {
    checks,
    incomingCurrency: query.currency ?? null,
    incomingAmount: Number.isSafeInteger(query.total_amount) ? query.total_amount : null,
    expectedAmount,
    orderAmountToman: record ? Number(record.order.total_amount) : null,
    paymentAmountToman: record ? Number(record.payment.amount) : null,
    pendingPaymentUpdated,
    accepted: finalValid,
  });

  await answerBalePreCheckout({
    queryId: query.id,
    ok: finalValid,
    errorMessage: "مبلغ یا وضعیت سفارش با اطلاعات فروشگاه مطابقت ندارد. لطفاً از فروشگاه فرتینی دوباره اقدام کنید.",
  });
}

async function handleSuccessfulPayment(
  paymentData: BaleSuccessfulPayment,
  chatId?: number | string,
  payerId?: number | string,
) {
  const payload = paymentData.invoice_payload || "";
  const record = payload ? await findPaymentAndOrder(payload) : null;

  if (!record) {
    throw new Error("BALE_PAYMENT_RECORD_NOT_FOUND");
  }

  // Bale may retry delivery. Once both records are paid, treat the duplicate as successful.
  if (record.payment.status === "SUCCESS" && record.order.payment_status === "PAID") {
    return;
  }

  const paymentMetadata = parsePaymentMetadata(record.payment.payload);
  const expectedAmount = tomanToRial(Number(record.order.total_amount));
  if (
    !payerId ||
    !paymentMetadata.bale_payer_id ||
    String(paymentMetadata.bale_payer_id) !== String(payerId) ||
    paymentData.currency !== "IRR" ||
    paymentData.total_amount !== expectedAmount ||
    Number(record.payment.amount) !== Number(record.order.total_amount) ||
    record.payment.payment_intent_id !== record.order.payment_intent_id ||
    !paymentData.telegram_payment_charge_id ||
    record.payment.status !== "PENDING" ||
    record.order.payment_status !== "UNPAID" ||
    record.order.status !== "PENDING_PAYMENT" ||
    Boolean(record.order.is_expired)
  ) {
    throw new Error("BALE_SUCCESSFUL_PAYMENT_VALIDATION_FAILED");
  }

  const connection = await db.getConnection();
  let orderNumber = record.order.order_number;

  try {
    await connection.beginTransaction();

    const [lockedOrders] = await connection.execute<OrderRow[]>(
      `
      SELECT id, cart_id, order_number, customer_name, total_amount, payment_status, payment_intent_id, status, created_at,
             (created_at < NOW() - INTERVAL '60 minutes') AS is_expired
      FROM orders
      WHERE id = ?
      FOR UPDATE
      `,
      [record.payment.order_id],
    );

    const [lockedPayments] = await connection.execute<RowDataPacket[]>(
      "SELECT id, provider, status, amount, payment_intent_id FROM payments WHERE id = ? FOR UPDATE",
      [record.payment.id],
    );

    const order = lockedOrders[0];
    const payment = lockedPayments[0];

    if (!order || !payment || payment.provider !== "bale_wallet") {
      throw new Error("BALE_PAYMENT_RECORD_NOT_FOUND");
    }

    if (order.payment_status === "PAID" || payment.status === "SUCCESS") {
      await connection.commit();
      return;
    }

    if (
      payment.status !== "PENDING" ||
      order.payment_status !== "UNPAID" ||
      order.status !== "PENDING_PAYMENT" ||
      payment.payment_intent_id !== order.payment_intent_id ||
      Boolean(order.is_expired) ||
      tomanToRial(Number(order.total_amount)) !== paymentData.total_amount ||
      Number(payment.amount) !== Number(order.total_amount)
    ) {
      throw new Error("BALE_PAYMENT_STATE_MISMATCH");
    }

    const paidAt = new Date().toISOString().slice(0, 19).replace("T", " ");
    const paymentPayload = JSON.stringify({
      ...paymentMetadata,
      source: "bale_webhook",
      currency: paymentData.currency,
      total_amount: paymentData.total_amount,
      invoice_payload: payload,
    });

    await connection.execute(
      `
      UPDATE payments
      SET status = 'SUCCESS',
          ref_id = ?,
          transaction_id = ?,
          payload = ?,
          raw_response = ?,
          paid_at = ?,
          updated_at = NOW()
      WHERE id = ?
      `,
      [
        paymentData.provider_payment_charge_id ?? null,
        paymentData.telegram_payment_charge_id,
        paymentPayload,
        paymentPayload,
        paidAt,
        record.payment.id,
      ],
    );

    await connection.execute(
      `
      UPDATE orders
      SET payment_status = 'PAID',
          status = 'PAID',
          paid_at = NOW(),
          updated_at = NOW()
      WHERE id = ?
      `,
      [record.payment.order_id],
    );

    if (order.cart_id) {
      await connection.execute(
        "DELETE FROM cart_items WHERE cart_id = ?",
        [order.cart_id],
      );

      await connection.execute(
        "UPDATE carts SET status = 'ORDERED', updated_at = NOW() WHERE id = ?",
        [order.cart_id],
      );
    }

    orderNumber = order.order_number;

    await adminNotificationRepository.create(
      {
        type: "payment_success",
        title: "پرداخت سفارش تأیید شد",
        message: "سفارش " + order.order_number +
          (order.customer_name ? " برای " + order.customer_name : "") +
          " با کیف پول بله پرداخت شد.",
        entity_type: "order",
        entity_id: record.payment.order_id,
      },
      connection,
    );

    await connection.commit();
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Bale payment rollback failed:", rollbackError);
    }
    throw error;
  } finally {
    connection.release();
  }

  if (chatId) {
    try {
      await sendBaleMessage(
        chatId,
        `پرداخت سفارش ${orderNumber} با موفقیت تأیید شد. از خرید شما از فرتینی سپاسگزاریم.`,
      );
    } catch (error) {
      console.error("Bale payment confirmation message failed:", error);
    }
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
) {
  const config = getBalePaymentConfig();
  if (!config) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const { secret } = await context.params;
  if (!matchesSecret(secret, config.webhookSecret)) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  let update: BaleUpdate;
  try {
    update = (await request.json()) as BaleUpdate;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    if (update.pre_checkout_query) {
      await handlePreCheckout(update.pre_checkout_query);
    } else if (update.message?.successful_payment) {
      await handleSuccessfulPayment(
        update.message.successful_payment,
        update.message.chat?.id,
        update.message.from?.id ?? update.message.chat?.id,
      );
    } else if (update.message) {
      const parsedStart = parseBaleStartCommand(update.message.text);
      await handleStartMessage(update.message);
      if (parsedStart.isStartCommand) {
        console.info("Bale start command processed", {
          updateId: update.update_id ?? null,
          chatType: update.message.chat?.type ?? null,
          payloadPresent: Boolean(parsedStart.payload),
          payloadValid: parsedStart.payloadValid,
          senderPresent: Boolean(update.message.from?.id),
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Bale webhook processing failed:", {
      updateId: update.update_id ?? null,
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

type ExpiredOrderCandidate = RowDataPacket & { id: number };
type PaymentExpiryRow = RowDataPacket & {
  id: number;
  status: string;
  is_recent_activity: boolean | number;
};
type OrderItemStockRow = RowDataPacket & {
  variant_id: number | null;
  quantity: number;
};

export async function GET(
  _request: NextRequest,
  context: RouteContext,
) {
  const config = getBalePaymentConfig();
  if (!config) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const { secret } = await context.params;
  if (!matchesSecret(secret, config.webhookSecret)) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  try {
    const [candidates] = await db.execute<ExpiredOrderCandidate[]>(
      `
      SELECT id
      FROM orders
      WHERE status = 'PENDING_PAYMENT'
        AND payment_status = 'UNPAID'
        AND created_at < NOW() - INTERVAL '60 minutes'
      ORDER BY created_at ASC
      LIMIT 100
      `,
    );

    let expiredCount = 0;

    for (const candidate of candidates) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [orders] = await connection.execute<OrderRow[]>(
          `
          SELECT id, cart_id, order_number, customer_name, total_amount, payment_status, status, created_at,
                 (created_at < NOW() - INTERVAL '60 minutes') AS is_expired
          FROM orders
          WHERE id = ?
          FOR UPDATE
          `,
          [candidate.id],
        );
        const order = orders[0];

        if (
          !order ||
          order.status !== "PENDING_PAYMENT" ||
          order.payment_status !== "UNPAID" ||
          !Boolean(order.is_expired)
        ) {
          await connection.commit();
          continue;
        }

        const [paymentRows] = await connection.execute<PaymentExpiryRow[]>(
          `
          SELECT id, status,
                 (status = 'PENDING' AND updated_at > NOW() - INTERVAL '10 minutes') AS is_recent_activity
          FROM payments
          WHERE order_id = ? AND provider = 'bale_wallet'
          FOR UPDATE
          `,
          [order.id],
        );

        const hasRecentPaymentActivity = paymentRows.some((payment) => Boolean(payment.is_recent_activity));

        if (hasRecentPaymentActivity) {
          await connection.commit();
          continue;
        }

        const [items] = await connection.execute<OrderItemStockRow[]>(
          "SELECT variant_id, quantity FROM order_items WHERE order_id = ? FOR UPDATE",
          [order.id],
        );

        for (const item of items) {
          if (!item.variant_id || !Number.isSafeInteger(Number(item.quantity))) continue;
          await connection.execute(
            "UPDATE product_variants SET stock_qty = stock_qty + ?, updated_at = NOW() WHERE id = ?",
            [Number(item.quantity), item.variant_id],
          );
        }

        await connection.execute(
          `
          UPDATE payments
          SET status = 'FAILED', updated_at = NOW()
          WHERE order_id = ? AND provider = 'bale_wallet' AND status = 'PENDING'
          `,
          [order.id],
        );

        await connection.execute(
          `
          UPDATE orders
          SET status = 'CANCELLED',
              payment_status = 'FAILED',
              cancelled_at = NOW(),
              updated_at = NOW()
          WHERE id = ? AND status = 'PENDING_PAYMENT' AND payment_status = 'UNPAID'
          `,
          [order.id],
        );

        await adminNotificationRepository.create(
          {
            type: "payment_expired",
            title: "سفارش پرداخت‌نشده لغو شد",
            message: "مهلت پرداخت سفارش " + order.order_number +
              " به پایان رسید و موجودی کالاها آزاد شد.",
            entity_type: "order",
            entity_id: order.id,
          },
          connection,
        );

        await connection.commit();
        expiredCount += 1;
      } catch (error) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          console.error("Bale expiry rollback failed:", rollbackError);
        }
        throw error;
      } finally {
        connection.release();
      }
    }

    return NextResponse.json({ ok: true, expired: expiredCount });
  } catch (error) {
    console.error("Bale unpaid-order expiry failed:", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

