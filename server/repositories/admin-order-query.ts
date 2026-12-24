export type AdminOrderFilter = {
  search?: string;
  status?: string;
  payment_status?: string;
  shipping_status?: "SHIPPED" | "NOT_SHIPPED";
};

const latinDigits = (text: string) => text.replace(/[۰-۹٠-٩]/g, digit =>
  String(digit.charCodeAt(0) - (digit >= "۰" ? 1776 : 1632)));
const searchPattern = (value: string) => "%" + value.replace(/[!%_]/g, char => "!" + char) + "%";

export function buildAdminOrderWhere(filters: AdminOrderFilter) {
  // The admin list only contains completed payment outcomes. Unpaid checkout attempts stay out of Orders.
  const conditions: string[] = ["o.payment_status IN ('PAID', 'FAILED')"];
  const values: string[] = [];
  const search = filters.search?.trim();
  if (search) {
    const number = latinDigits(search);
    const matches = [
      "CAST(o.id AS text) ILIKE ? ESCAPE '!'",
      "o.order_number ILIKE ? ESCAPE '!'",
      "o.customer_name ILIKE ? ESCAPE '!'",
      "o.customer_phone ILIKE ? ESCAPE '!'",
      "o.customer_landline ILIKE ? ESCAPE '!'",
      "o.customer_email ILIKE ? ESCAPE '!'",
      `EXISTS (SELECT 1 FROM order_items matching_item WHERE matching_item.order_id = o.id
        AND matching_item.product_name ILIKE ? ESCAPE '!')`,
    ];
    values.push(searchPattern(number), searchPattern(number), searchPattern(search),
      searchPattern(number), searchPattern(number), searchPattern(search), searchPattern(search));
    if (/^[+()0-9\s-]+$/.test(number)) {
      let phone = number.replace(/[^0-9]/g, "");
      if (/^(0098|98|0)9[0-9]{2,}$/.test(phone)) phone = phone.replace(/^(0098|98|0)/, "");
      if (phone.length >= 3) {
        const digits = (column: string) =>
          `regexp_replace(translate(COALESCE(${column}, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^0-9]', '', 'g')`;
        matches.push(`${digits("o.customer_phone")} LIKE ?`, `${digits("o.customer_landline")} LIKE ?`);
        values.push(searchPattern(phone), searchPattern(phone));
      }
    }
    conditions.push(`(${matches.join(" OR ")})`);
  }
  if (filters.status) {
    conditions.push("o.status = ?");
    values.push(filters.status);
  }
  if (filters.payment_status) {
    conditions.push("o.payment_status = ?");
    values.push(filters.payment_status);
  }
  // DELIVERED is the end of the shipment lifecycle, not awaiting shipment.
  if (filters.shipping_status === "SHIPPED") conditions.push("o.status IN ('SHIPPED', 'DELIVERED')");
  if (filters.shipping_status === "NOT_SHIPPED") conditions.push("o.status NOT IN ('SHIPPED', 'DELIVERED')");
  return { whereClause: conditions.length ? "WHERE " + conditions.join(" AND ") : "", values };
}

// Only one payment record may decorate an order. Prefer recorded success when
// the order is paid/refunded, then the most recent attempt by immutable ID.
export const adminOrderPaymentJoin = `LEFT JOIN LATERAL (
  SELECT attempt.* FROM payments attempt WHERE attempt.order_id = o.id
  ORDER BY CASE WHEN o.payment_status IN ('PAID', 'REFUNDED')
    AND attempt.status = 'SUCCESS' THEN 0 ELSE 1 END, attempt.id DESC
  LIMIT 1
) p ON TRUE`;
