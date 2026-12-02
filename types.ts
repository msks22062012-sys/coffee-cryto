export type ModelKind =
  | "espresso"
  | "cappuccino"
  | "latte"
  | "coldbrew"
  | "donut"
  | "macaron"
  | "cheesecake";

export type Product = {
  id: number;
  slug: string;
  name: string;
  description: string;
  notes: string;
  category: "coffee" | "dessert";
  priceRub: number;
  volume: string;
  model: ModelKind;
  tint: string;
};

export type PaymentProvider = "yookassa" | "demo";

export type OrderSummary = {
  token: string;
  number: number;
  status: "pending" | "paid" | "failed";
  provider: PaymentProvider;
  customerName: string;
  pickup: string;
  totalRub: number;
  cardBrand: string | null;
  cardLast4: string | null;
  items: Array<{ name: string; priceRub: number; quantity: number }>;
};

export type CartLine = { productId: number; quantity: number };

export const PICKUP_OPTIONS = ["Как можно скорее", "Через 15 минут", "Через 30 минут", "Через час"] as const;

export const MAX_QUANTITY = 20;

export function formatRub(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;
}
