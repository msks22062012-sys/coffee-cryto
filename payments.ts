import type { PaymentProvider } from "@/lib/types";

const YOOKASSA_API = "https://api.yookassa.ru/v3";
/** Если платёжный сервис не ответил за это время, показываем покупателю понятную ошибку. */
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Провайдер выбирается по переменным окружения:
 * YOOKASSA_SHOP_ID + YOOKASSA_SECRET_KEY → настоящие платежи через виджет ЮKassa,
 * иначе — встроенный тестовый режим, в котором деньги не списываются.
 */
export function getProvider(): PaymentProvider {
  return process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY ? "yookassa" : "demo";
}

function authHeader(): string {
  const raw = `${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`;
  return `Basic ${Buffer.from(raw).toString("base64")}`;
}

export type YooKassaPayment = {
  id: string;
  status: "pending" | "waiting_for_capture" | "succeeded" | "canceled";
  paid: boolean;
  amount: { value: string; currency: string };
  confirmation?: { type: string; confirmation_token?: string };
  payment_method?: { type?: string; card?: { last4?: string; card_type?: string } };
};

export async function createYooKassaPayment(input: {
  amountRub: number;
  orderNumber: number;
  orderToken: string;
}): Promise<{ id: string; confirmationToken: string }> {
  const response = await fetch(`${YOOKASSA_API}/payments`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
      // Токен заказа уникален, поэтому повторный запрос не создаст второй платёж.
      "Idempotence-Key": input.orderToken,
    },
    body: JSON.stringify({
      amount: { value: `${input.amountRub}.00`, currency: "RUB" },
      confirmation: { type: "embedded" },
      capture: true,
      description: `Заказ №${input.orderNumber} — кофейня «Зерно»`,
      metadata: { order_token: input.orderToken },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`YooKassa create payment failed: ${response.status}`);
  }

  const payment = (await response.json()) as YooKassaPayment;
  const confirmationToken = payment.confirmation?.confirmation_token;
  if (!payment.id || !confirmationToken) {
    throw new Error("YooKassa response has no confirmation token");
  }
  return { id: payment.id, confirmationToken };
}

export async function fetchYooKassaPayment(paymentId: string): Promise<YooKassaPayment> {
  const response = await fetch(`${YOOKASSA_API}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader() },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`YooKassa fetch payment failed: ${response.status}`);
  }
  return (await response.json()) as YooKassaPayment;
}

/** В тестовом режиме карта с такими последними цифрами имитирует отказ банка. */
export const DEMO_DECLINE_LAST4 = "0002";

const KNOWN_BRANDS = new Set(["Мир", "Visa", "Mastercard", "Карта"]);

export function normalizeBrand(value: unknown): string {
  return typeof value === "string" && KNOWN_BRANDS.has(value) ? value : "Карта";
}
