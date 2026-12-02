import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import type { OrderRow } from "@/db/schema";
import { fetchYooKassaPayment } from "@/lib/payments";

/**
 * Сверяет заказ с платежом в ЮKassa. Статус никогда не берём из браузера или тела
 * вебхука: запрашиваем платёж по API и проверяем, что сумма совпадает с заказом.
 */
export async function syncYooKassaOrder(order: OrderRow): Promise<void> {
  if (order.status !== "pending" || order.provider !== "yookassa" || !order.providerPaymentId) return;

  const payment = await fetchYooKassaPayment(order.providerPaymentId);
  const amountMatches = payment.amount?.currency === "RUB" && Number(payment.amount.value) === order.totalRub;
  const stillPending = and(eq(orders.id, order.id), eq(orders.status, "pending"));

  if (payment.status === "succeeded" && payment.paid && amountMatches) {
    await db
      .update(orders)
      .set({
        status: "paid",
        paidAt: new Date(),
        cardBrand: payment.payment_method?.card?.card_type ?? null,
        cardLast4: payment.payment_method?.card?.last4 ?? null,
      })
      .where(stillPending);
  } else if (payment.status === "canceled") {
    await db.update(orders).set({ status: "failed" }).where(stillPending);
  }
}
