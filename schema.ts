import { integer, pgTable, serial, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  notes: text("notes").notNull().default(""),
  category: text("category").notNull(),
  priceRub: integer("price_rub").notNull(),
  volume: text("volume").notNull(),
  model: text("model").notNull(),
  tint: text("tint").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  token: uuid("token").notNull().unique().defaultRandom(),
  customerName: text("customer_name").notNull(),
  phone: text("phone").notNull(),
  pickup: text("pickup").notNull(),
  comment: text("comment").notNull().default(""),
  totalRub: integer("total_rub").notNull(),
  status: text("status").notNull().default("pending"),
  provider: text("provider").notNull(),
  providerPaymentId: text("provider_payment_id"),
  cardBrand: text("card_brand"),
  cardLast4: text("card_last4"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
});

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id),
  name: text("name").notNull(),
  priceRub: integer("price_rub").notNull(),
  quantity: integer("quantity").notNull(),
});

export type ProductRow = typeof products.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;
