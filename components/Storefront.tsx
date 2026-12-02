"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CartDrawer } from "@/components/CartDrawer";
import { MAX_QUANTITY, formatRub } from "@/lib/types";
import type { CartLine, OrderSummary, PaymentProvider, Product } from "@/lib/types";

const HeroScene = dynamic(() => import("@/components/three/HeroScene"), { ssr: false });
const StageScene = dynamic(() => import("@/components/three/StageScene"), {
  ssr: false,
  loading: () => (
    <p className="flex h-full items-center justify-center text-sm text-oat" role="status">
      Загружаем 3D-модель…
    </p>
  ),
});

const CART_KEY = "zerno-cart-v1";

const MARQUEE = ["свежая обжарка", "Эфиопия Гуджи", "Колумбия Уила", "овсяное и миндальное молоко", "десерты своей выпечки", "колд брю — 18 часов"];

const FACTS = [
  { value: "с 8:00", label: "варим каждый день" },
  { value: "5 минут", label: "и заказ на стойке" },
  { value: "3 недели", label: "максимум от обжарки" },
];

const PRINCIPLES = [
  {
    title: "Обжариваем по вторникам",
    text: "Зерно в кофемолке не старше трёх недель. Дату обжарки пишем на каждой пачке.",
  },
  {
    title: "Настраиваем помол каждое утро",
    text: "Под зерно, влажность и погоду — поэтому капучино в понедельник такой же, как в субботу.",
  },
  {
    title: "Молоко — на ваш выбор",
    text: "Коровье, овсяное, кокосовое или миндальное. Без доплаты за растительное.",
  },
];

function plural(count: number, forms: [string, string, string]) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

function BeanMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 text-crema" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <ellipse cx="12" cy="12" rx="6.2" ry="9" transform="rotate(32 12 12)" />
      <path d="M8.2 18.2c1.2-3.4 6.2-5.2 7.6-12.4" />
    </svg>
  );
}

export function Storefront({ products, provider }: { products: Product[]; provider: PaymentProvider }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedSlug, setSelectedSlug] = useState(products[1]?.slug ?? products[0]?.slug ?? "");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [receipt, setReceipt] = useState<OrderSummary | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const hydrated = useRef(false);
  const returnToken = useRef<string | null>(null);

  const selected = products.find((product) => product.slug === selectedSlug) ?? products[0];
  const quantityOf = useCallback(
    (productId: number) => cart.find((line) => line.productId === productId)?.quantity ?? 0,
    [cart],
  );
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const total = useMemo(
    () =>
      cart.reduce((sum, line) => {
        const product = products.find((item) => item.id === line.productId);
        return sum + (product ? product.priceRub * line.quantity : 0);
      }, 0),
    [cart, products],
  );
  const groups = useMemo(
    () => [
      { title: "Кофе и напитки", items: products.filter((product) => product.category === "coffee") },
      { title: "Десерты", items: products.filter((product) => product.category === "dessert") },
    ],
    [products],
  );

  // Корзина переживает перезагрузку страницы и возврат из платёжной формы.
  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]");
      if (Array.isArray(parsed)) {
        const ids = new Set(products.map((product) => product.id));
        const restored = (parsed as CartLine[]).filter(
          (line) =>
            ids.has(line?.productId) && Number.isInteger(line?.quantity) && line.quantity > 0 && line.quantity <= MAX_QUANTITY,
        );
        if (restored.length > 0) setCart(restored);
      }
    } catch {
      // Повреждённые данные корзины просто игнорируем.
    }
    hydrated.current = true;
  }, [products]);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // Приватный режим: корзина живёт до закрытия вкладки.
    }
  }, [cart]);

  const confirmOrder = useCallback(async (token: string) => {
    try {
      const response = await fetch(`/api/orders/${token}/confirm`, { method: "POST" });
      const data = await response.json().catch(() => null);
      if (data?.order) {
        const order = data.order as OrderSummary;
        setReceipt(order);
        setDrawerOpen(true);
        if (order.status === "paid") setCart([]);
      }
    } catch {
      // Нет сети: пользователь сможет открыть ссылку ещё раз.
    }
  }, []);

  // Возврат из формы ЮKassa: /?order=<token>
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("order");
    if (!token) return;
    returnToken.current = token;
    window.history.replaceState(null, "", window.location.pathname);
    void confirmOrder(token);
  }, [confirmOrder]);

  const setQuantity = (productId: number, quantity: number) => {
    const next = Math.min(Math.max(quantity, 0), MAX_QUANTITY);
    setCart((current) => {
      const rest = current.filter((line) => line.productId !== productId);
      if (next === 0) return rest;
      return current.some((line) => line.productId === productId)
        ? current.map((line) => (line.productId === productId ? { ...line, quantity: next } : line))
        : [...rest, { productId, quantity: next }];
    });
  };

  const add = (product: Product) => {
    const next = quantityOf(product.id) + 1;
    if (next > MAX_QUANTITY) return;
    setQuantity(product.id, next);
    setSelectedSlug(product.slug);
    setAnnouncement(`${product.name} — в корзине, ${next} шт.`);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setReceipt(null);
  };

  const handleReceipt = (order: OrderSummary) => {
    setReceipt(order);
    if (order.status === "paid") setCart([]);
  };

  const cartLabel = count === 0 ? "Корзина пуста" : `Корзина: ${count} ${plural(count, ["позиция", "позиции", "позиций"])}`;

  return (
    <>
      <a href="#menu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-crema focus:px-4 focus:py-2 focus:text-roast">
        Перейти к меню
      </a>

      <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-roast/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <a href="#top" className="flex items-center gap-2 font-display text-2xl font-semibold tracking-tight">
            <BeanMark />
            Зерно
          </a>
          <nav aria-label="Основная навигация" className="hidden items-center gap-8 text-sm text-oat md:flex">
            <a href="#menu" className="transition-colors hover:text-cream">Меню</a>
            <a href="#about" className="transition-colors hover:text-cream">О кофейне</a>
            <a href="#visit" className="transition-colors hover:text-cream">Как найти</a>
          </nav>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={cartLabel}
            className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium transition-colors hover:border-crema/60 hover:bg-husk"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" />
              <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
            </svg>
            Корзина
            {count > 0 ? (
              <span key={count} className="flex h-6 min-w-6 animate-pop items-center justify-center rounded-full bg-crema px-1.5 text-xs font-bold text-roast tabular-nums">
                {count}
              </span>
            ) : null}
          </button>
        </div>
      </header>

      <main id="top">
        {/* ---------- Герой ---------- */}
        <section className="hero-glow relative flex min-h-svh overflow-hidden">
          <div className="absolute inset-0" aria-hidden="true">
            <HeroScene />
          </div>
          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col px-5 pb-[42svh] pt-28 sm:px-8 lg:justify-center lg:pb-16 lg:pt-24">
            <div className="max-w-xl">
              <p className="animate-rise text-xs font-semibold uppercase tracking-[0.2em] text-crema">Кофейня и обжарка · Покровка, 12</p>
              <h1 className="mt-5 animate-rise font-display text-[clamp(2.9rem,7.2vw,6rem)] font-semibold leading-[0.95] tracking-tight [animation-delay:90ms]">
                Кофе, который хочется <em className="font-medium text-crema">рассмотреть</em>
              </h1>
              <p className="mt-6 max-w-md animate-rise text-lg leading-relaxed text-cream/85 [animation-delay:180ms]">
                Обжариваем зерно каждый вторник и варим с восьми утра. Покрутите чашку в 3D, соберите заказ и оплатите
                онлайн — он будет ждать на стойке.
              </p>
              <div className="mt-8 flex animate-rise flex-wrap gap-3 [animation-delay:270ms]">
                <a href="#menu" className="inline-flex h-13 items-center rounded-full bg-crema px-7 text-base font-semibold text-roast transition-[background-color,transform] hover:bg-[#ecb574] active:scale-[0.98]">
                  Выбрать кофе
                </a>
                <a href="#visit" className="inline-flex h-13 items-center rounded-full border border-cream/25 px-7 text-base font-medium transition-colors hover:border-cream/60 hover:bg-cream/5">
                  Как нас найти
                </a>
              </div>
              <dl className="mt-12 hidden animate-rise gap-10 [animation-delay:360ms] lg:flex">
                {FACTS.map((fact) => (
                  <div key={fact.label}>
                    <dt className="font-display text-3xl font-semibold">{fact.value}</dt>
                    <dd className="mt-1 text-sm text-oat">{fact.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <div className="overflow-hidden border-y border-line bg-bark py-4" aria-hidden="true">
          <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-display text-2xl italic text-cream/70">
            {[...MARQUEE, ...MARQUEE].map((item, i) => (
              <span key={i} className="flex items-center gap-10">
                {item}
                <span className="h-1.5 w-1.5 rounded-full bg-crema" />
              </span>
            ))}
          </div>
        </div>

        {/* ---------- Меню с 3D-подиумом ---------- */}
        <section id="menu" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-crema">Меню</p>
          <h2 className="mt-4 max-w-2xl font-display text-[clamp(2.4rem,5vw,4rem)] font-semibold leading-none tracking-tight">
            Выберите — и покрутите
          </h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-cream/85">
            Нажмите на позицию, и она появится на подиуме. Модель можно вращать: потяните её в сторону.
          </p>

          <div className="mt-10 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
            <div className="sticky top-16 z-20 -mx-5 bg-roast px-5 pb-4 pt-2 sm:-mx-8 sm:px-8 lg:top-24 lg:mx-0 lg:self-start lg:bg-transparent lg:p-0">
              <div className="stage-glow relative h-[36svh] min-h-60 overflow-hidden rounded-3xl border border-line lg:h-[min(72vh,660px)]">
                {selected ? (
                  <StageScene
                    slug={selected.slug}
                    kind={selected.model}
                    tint={selected.tint}
                    label={`3D-модель: ${selected.name}. Вращается, можно повернуть перетаскиванием.`}
                  />
                ) : null}
                <p className="pointer-events-none absolute left-4 top-4 rounded-full border border-line bg-roast/70 px-3 py-1.5 text-xs text-oat backdrop-blur">
                  ↔ потяните, чтобы повернуть
                </p>
                {selected ? (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-roast/95 via-roast/60 to-transparent p-4 pt-16 lg:p-6 lg:pt-24">
                    <div className="min-w-0">
                      <p className="text-balance font-display text-3xl font-semibold leading-none lg:text-4xl">{selected.name}</p>
                      <p className="mt-2 text-xs uppercase tracking-[0.14em] text-crema">{selected.notes}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => add(selected)}
                      className="pointer-events-auto hidden h-13 shrink-0 items-center rounded-full bg-crema px-6 font-semibold text-roast transition-[background-color,transform] hover:bg-[#ecb574] active:scale-[0.98] lg:inline-flex"
                    >
                      В корзину · {formatRub(selected.priceRub)}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-6 space-y-10 lg:mt-0">
              {groups.map((group) => (
                <div key={group.title}>
                  <h3 className="mb-3 border-b border-line pb-3 text-sm font-semibold uppercase tracking-[0.16em] text-oat">{group.title}</h3>
                  <ul className="space-y-1">
                    {group.items.map((product) => {
                      const active = product.slug === selected?.slug;
                      const quantity = quantityOf(product.id);
                      return (
                        <li
                          key={product.id}
                          className={`relative flex items-start gap-4 rounded-2xl border p-4 transition-colors ${
                            active ? "border-crema/50 bg-husk" : "border-transparent hover:bg-bark"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedSlug(product.slug)}
                            aria-pressed={active}
                            className="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-2xl"
                          >
                            <span className="flex flex-wrap items-baseline gap-x-3">
                              <span className="font-display text-2xl font-semibold">{product.name}</span>
                              <span className="text-sm text-oat">{product.volume}</span>
                            </span>
                            <span className="mt-1 block text-sm leading-relaxed text-oat">{product.description}</span>
                            <span className="mt-2 block text-xs uppercase tracking-[0.14em] text-crema">{product.notes}</span>
                          </button>
                          <div className="relative z-10 flex shrink-0 flex-col items-end gap-2">
                            <span className="font-display text-2xl font-semibold tabular-nums">{formatRub(product.priceRub)}</span>
                            <button
                              type="button"
                              onClick={() => add(product)}
                              disabled={quantity >= MAX_QUANTITY}
                              aria-label={`Добавить в корзину: ${product.name}`}
                              className="inline-flex h-11 items-center rounded-full border border-crema/60 px-4 text-sm font-semibold text-crema transition-colors hover:bg-crema hover:text-roast active:scale-[0.97] disabled:opacity-50"
                            >
                              Добавить
                            </button>
                            {quantity > 0 ? <span className="text-xs text-oat tabular-nums">в корзине: {quantity}</span> : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- О кофейне ---------- */}
        <section id="about" className="border-y border-line bg-bark">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:gap-20 lg:py-28">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-crema">О кофейне</p>
              <h2 className="mt-4 font-display text-[clamp(2.4rem,5vw,4rem)] font-semibold leading-none tracking-tight">
                Ростер стоит за стеной, а не на складе
              </h2>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-cream/85">
                Мы маленькая кофейня с собственной обжаркой. Покупаем зерно небольшими лотами, жарим сами и рассказываем,
                что у вас в чашке, — без лекций, если вы просто зашли за капучино.
              </p>
            </div>
            <ol className="divide-y divide-line border-y border-line">
              {PRINCIPLES.map((item, i) => (
                <li key={item.title} className="flex gap-6 py-7">
                  <span className="font-display text-3xl italic text-crema tabular-nums">0{i + 1}</span>
                  <div>
                    <h3 className="font-display text-2xl font-semibold">{item.title}</h3>
                    <p className="mt-2 leading-relaxed text-oat">{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Как найти ---------- */}
        <section id="visit" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-crema">Как найти</p>
          <h2 className="mt-4 font-display text-[clamp(2.4rem,5vw,4rem)] font-semibold leading-none tracking-tight">Заходите на Покровку</h2>
          <dl className="mt-10 grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-oat">Адрес</dt>
              <dd className="mt-2 font-display text-2xl font-semibold">Москва, ул. Покровка, 12</dd>
              <dd className="mt-1 text-oat">5 минут от метро «Китай-город»</dd>
            </div>
            <div>
              <dt className="text-sm text-oat">Часы работы</dt>
              <dd className="mt-2 font-display text-2xl font-semibold">Пн–Пт 8:00–22:00</dd>
              <dd className="mt-1 text-oat">Сб–Вс 9:00–23:00</dd>
            </div>
            <div>
              <dt className="text-sm text-oat">Связь</dt>
              <dd className="mt-2 font-display text-2xl font-semibold">
                <a href="tel:+74951234567" className="underline decoration-crema/50 underline-offset-4 transition-colors hover:text-crema">
                  +7 495 123-45-67
                </a>
              </dd>
              <dd className="mt-1 text-oat">hello@zerno.coffee</dd>
            </div>
          </dl>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-8 pb-28 text-center text-sm text-oat sm:px-8 lg:pb-8">
        © 2026 «Зерно». Кофе готовим сразу после оплаты — заберите его, пока горячий.
      </footer>

      {count > 0 && !drawerOpen ? (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="fixed inset-x-4 bottom-4 z-30 flex h-14 items-center justify-between rounded-full bg-crema px-6 font-semibold text-roast shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] transition-transform active:scale-[0.98] lg:hidden"
        >
          <span>
            {count} {plural(count, ["позиция", "позиции", "позиций"])}
          </span>
          <span className="tabular-nums">Оформить · {formatRub(total)}</span>
        </button>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <CartDrawer
        open={drawerOpen}
        products={products}
        cart={cart}
        provider={provider}
        receipt={receipt}
        onClose={closeDrawer}
        onQuantity={setQuantity}
        onReceipt={handleReceipt}
        onRecheck={() => {
          if (returnToken.current) void confirmOrder(returnToken.current);
        }}
      />
    </>
  );
}
