import { NextRequest } from "next/server";
import { successResponse, errorResponse } from "@/lib/response";
import { db } from "@/lib/db";
import { paymentRepository } from "@/server/repositories/payment.repository";
import {
  createBaleInvoicePayload,
  createBaleStartLink,
  getBalePaymentConfig,
  tomanToRial,
} from "@/server/services/bale-payment.service";
import type { RowDataPacket } from "mysql2/promise";

type OrderRow = RowDataPacket & {
  id: number;
  customer_id: number | null;
  order_number: string;
  total_amount: number | string;
  payment_status: string | null;
  status: string | null;
  payment_intent_id: string | null;
  created_at: string | Date;
};

function isOrderExpired(createdAt: string | Date): boolean {
  const timestamp = createdAt instanceof Date ? createdAt.getTime() : Date.parse(createdAt);
  return !Number.isFinite(timestamp) || timestamp < Date.now() - 60 * 60 * 1000;
}

export async function POST(request: NextRequest) {
  try {
    if (!getBalePaymentConfig()) {
      return errorResponse("پرداخت بله هنوز در تنظیمات سرور فعال نشده است.", 503);
    }

    const body = await request.json();
    const orderId = Number(body?.order_id);
    const checkoutToken =
      typeof body?.checkout_token === "string" ? body.checkout_token.trim() : "";

    if (!Number.isSafeInteger(orderId) || orderId <= 0 || !/^[A-Za-z0-9_-]{32,128}$/.test(checkoutToken)) {
      return errorResponse("اطلاعات درخواست پرداخت معتبر نیست.", 400);
    }

    const [orders] = await db.execute<OrderRow[]>(
      `
      SELECT id, customer_id, order_number, total_amount, payment_status, status, payment_intent_id, created_at
      FROM orders
      WHERE id = ?
      LIMIT 1
      `,
      [orderId],
    );

    const order = orders[0];
    if (!order) {
      return errorResponse("سفارش پیدا نشد.", 404);
    }

    // The unguessable checkout token is a one-order capability. An order ID alone
    // must never be enough to create a payment link.
    if (!order.payment_intent_id || order.payment_intent_id !== checkoutToken) {
      return errorResponse("اعتبار پرداخت این سفارش معتبر نیست. از صفحه تسویه‌حساب دوباره اقدام کنید.", 403);
    }

    if (order.payment_status === "PAID" || order.status === "PAID") {
      return errorResponse("این سفارش قبلاً پرداخت شده است.", 409);
    }

    if (order.payment_status !== "UNPAID" || order.status !== "PENDING_PAYMENT") {
      return errorResponse("وضعیت سفارش اجازه پرداخت نمی‌دهد.", 409);
    }

    if (isOrderExpired(order.created_at)) {
      return errorResponse("مهلت پرداخت این سفارش به پایان رسیده است. لطفاً سفارش تازه‌ای ثبت کنید.", 409);
    }

    const amountToman = Number(order.total_amount);
    const amountRial = tomanToRial(amountToman);

    let payment = await paymentRepository.findByOrderId(orderId);

    if (payment?.status === "SUCCESS") {
      return errorResponse("این سفارش در حال ثبت نهایی پرداخت است؛ پرداخت دوباره انجام ندهید.", 409);
    }

    if (
      payment &&
      payment.provider === "bale_wallet" &&
      payment.status === "PENDING" &&
      payment.authority &&
      payment.payment_intent_id === checkoutToken &&
      Number(payment.amount) === amountToman
    ) {
      // Reuse the same invoice payload so a previously delivered invoice remains valid.
    } else {
      const payload = createBaleInvoicePayload();
      const paymentMetadata = JSON.stringify({
        order_id: orderId,
        checkout_token: checkoutToken,
        currency: "IRR",
        total_amount: amountRial,
      });

      if (payment) {
        // The database has a unique index on payments.payment_intent_id.
        // Reuse the existing row instead of inserting a second row for this order.
        await db.execute(
          `
          UPDATE payments
          SET provider = 'bale_wallet',
              authority = ?,
              ref_id = NULL,
              transaction_id = NULL,
              payment_intent_id = ?,
              amount = ?,
              status = 'PENDING',
              payload = ?,
              raw_response = NULL,
              paid_at = NULL,
              updated_at = NOW()
          WHERE id = ?
          `,
          [payload, checkoutToken, amountToman, paymentMetadata, payment.id],
        );
      } else {
        await paymentRepository.create({
          order_id: orderId,
          provider: "bale_wallet",
          authority: payload,
          amount: amountToman,
          status: "PENDING",
          payment_intent_id: checkoutToken,
          payload: {
            order_id: orderId,
            checkout_token: checkoutToken,
            currency: "IRR",
            total_amount: amountRial,
          },
        });
      }

      payment = await paymentRepository.findByOrderId(orderId);
    }

    if (
      !payment ||
      payment.provider !== "bale_wallet" ||
      payment.status !== "PENDING" ||
      !payment.authority
    ) {
      throw new Error("BALE_PAYMENT_RECORD_CREATION_FAILED");
    }

    const botConfig = getBalePaymentConfig();
    if (!botConfig) {
      return errorResponse("تنظیمات پرداخت بله ناقص است.", 503);
    }

    const paymentUrl = createBaleStartLink(
      botConfig.botUsername,
      String(payment.authority),
    );

    return successResponse(
      {
        order_id: orderId,
        order_number: order.order_number,
        provider: "bale_wallet",
        amount_toman: amountToman,
        amount_rial: amountRial,
        payment_url: paymentUrl,
      },
      "لینک پرداخت کیف پول بله ساخته شد.",
      200,
    );
  } catch (error) {
    console.error("Bale payment request failed:", {
      message: error instanceof Error ? error.message : "Unknown error",
    });

    if (error instanceof Error && error.message === "INVALID_PAYMENT_AMOUNT") {
      return errorResponse("مبلغ سفارش برای پرداخت معتبر نیست.", 400);
    }

    return errorResponse("امکان ایجاد فاکتور پرداخت بله وجود ندارد. لطفاً دوباره تلاش کنید.", 500);
  }
}
