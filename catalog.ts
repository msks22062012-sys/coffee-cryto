import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products } from "@/db/schema";
import type { ModelKind, OrderSummary, Product } from "@/lib/types";

const SEED: Array<Omit<Product, "id">> = [
  {
    slug: "espresso",
    name: "Эспрессо",
    description: "Двойной шот из зерна Эфиопия Гуджи. Плотный, сладкий, с долгим послевкусием.",
    notes: "чернослив · какао · цедра",
    category: "coffee",
    priceRub: 190,
    volume: "60 мл",
    model: "espresso",
    tint: "#3a1d0f",
  },
  {
    slug: "cappuccino",
    name: "Капучино",
    description: "Эспрессо и молоко, взбитое до глянцевой микропены. Классика, которую берут чаще всего.",
    notes: "карамель · орех · сливки",
    category: "coffee",
    priceRub: 290,
    volume: "250 мл",
    model: "cappuccino",
    tint: "#b9824f",
  },
  {
    slug: "latte",
    name: "Латте",
    description: "Мягкий молочный кофе в высоком стекле. Слои видно, пока не размешаете.",
    notes: "печенье · ваниль · молочный шоколад",
    category: "coffee",
    priceRub: 320,
    volume: "350 мл",
    model: "latte",
    tint: "#c79a6b",
  },
  {
    slug: "matcha-latte",
    name: "Матча-латте",
    description: "Церемониальная матча из Удзи на молоке. Без кофе, но бодрит не хуже.",
    notes: "зелёный чай · сливки · мёд",
    category: "coffee",
    priceRub: 360,
    volume: "350 мл",
    model: "latte",
    tint: "#8fae5b",
  },
  {
    slug: "cold-brew",
    name: "Колд брю",
    description: "Кофе холодного заваривания — настаиваем 18 часов. Подаём со льдом.",
    notes: "вишня · тёмный шоколад · ром",
    category: "coffee",
    priceRub: 340,
    volume: "400 мл",
    model: "coldbrew",
    tint: "#4a2413",
  },
  {
    slug: "donut",
    name: "Пончик с глазурью",
    description: "Дрожжевое тесто, малиновая глазурь и посыпка. Жарим каждое утро.",
    notes: "малина · ваниль",
    category: "dessert",
    priceRub: 180,
    volume: "90 г",
    model: "donut",
    tint: "#e58aa0",
  },
  {
    slug: "macarons",
    name: "Макарон, 3 шт.",
    description: "Миндальные пирожные с ганашем: фисташка, малина и солёная карамель.",
    notes: "миндаль · ганаш",
    category: "dessert",
    priceRub: 330,
    volume: "60 г",
    model: "macaron",
    tint: "#a9c58a",
  },
  {
    slug: "cheesecake",
    name: "Чизкейк Сан-Себастьян",
    description: "Баскский чизкейк с обожжённой корочкой и кремовой серединой.",
    notes: "сливочный сыр · карамель",
    category: "dessert",
    priceRub: 390,
    volume: "140 г",
    model: "cheesecake",
    tint: "#f1d79a",
  },
];

let seeded = false;

async function ensureSeeded() {
  if (seeded) return;
  const existing = await db.select({ id: products.id }).from(products).limit(1);
  if (existing.length === 0) {
    await db
      .insert(products)
      .values(SEED.map((item, index) => ({ ...item, sortOrder: index })))
      .onConflictDoNothing({ target: products.slug });
  }
  seeded = true;
}

export async function listProducts(): Promise<Product[]> {
  await ensureSeeded();
  const rows = await db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    notes: row.notes,
    category: row.category === "dessert" ? "dessert" : "coffee",
    priceRub: row.priceRub,
    volume: row.volume,
    model: row.model as ModelKind,
    tint: row.tint,
  }));
}

export async function getOrderSummary(token: string): Promise<OrderSummary | null> {
  const [order] = await db.select().from(orders).where(eq(orders.token, token)).limit(1);
  if (!order) return null;
  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.id));

  return {
    token: order.token,
    number: order.id,
    status: order.status === "paid" ? "paid" : order.status === "failed" ? "failed" : "pending",
    provider: order.provider === "yookassa" ? "yookassa" : "demo",
    customerName: order.customerName,
    pickup: order.pickup,
    totalRub: order.totalRub,
    cardBrand: order.cardBrand,
    cardLast4: order.cardLast4,
    items: items.map((item) => ({
      name: item.name,
      priceRub: item.priceRub,
      quantity: item.quantity,
    })),
  };
}
